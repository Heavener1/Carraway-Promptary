"""Import the motion-study (dance reverse-engineering) prompts into Promptary.

Run with:  uv run python scripts/seed_dance_prompts.py
Re-import after editing manifest.json / prompt text:  add --force

The source of truth lives in scripts/data/dance/:
  manifest.json        video metadata, action timeline, tags, descriptions
  dance_NN_i2va.txt     H3 version C (image-to-video, first frame reference)
  dance_NN_t2va.txt     H3 version D (text-to-video, no reference image)
  videos/              browser-playable H.264 source clips
  posters/             first-frame posters

Both prompt variants are stored in one Prompt record inside positive_prompt,
separated by fixed markers; GET /api/v1/dance splits them back out. Assets are
one output video plus one input poster, so the existing gallery, cover picker
and detail page work without any schema change.
"""

from __future__ import annotations

import asyncio
import json
import shutil
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.database import SessionLocal, init_db  # noqa: E402
from app.main import seed_admin  # noqa: E402
from app.models.prompt import Prompt  # noqa: E402
from app.models.user import User  # noqa: E402
from app.schemas.prompt import (  # noqa: E402
    AssetRole,
    CreateStatus,
    MediaType,
    PromptAssetInput,
    PromptCreate,
    PromptType,
    Visibility,
)
from app.services.prompt_service import (  # noqa: E402
    create_prompt,
    delete_prompt,
    get_prompt_by_id,
    review_prompt,
)

DATA_DIR = Path(__file__).resolve().parent / "data" / "dance"
MEDIA_SUBDIR = "2026/11"

MARKER_C = "----- VERSION C / I2VA -----"
MARKER_D = "----- VERSION D / T2VA -----"


def ensure_media(filename: str) -> str:
    """Copy a clip/poster from the bundled data dir into the served media tree."""
    if filename.endswith(".mp4"):
        source = DATA_DIR / "videos" / filename
    else:
        source = DATA_DIR / "posters" / filename
    destination = settings.media_root / MEDIA_SUBDIR / filename
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not destination.exists():
        if not source.exists():
            raise SystemExit(f"Missing bundled asset: {source}")
        shutil.copy2(source, destination)
    return f"{settings.media_url_prefix}/{MEDIA_SUBDIR}/{filename}"


def build_positive_prompt(i2va: str, t2va: str) -> str:
    return f"{MARKER_C}\n{i2va.strip()}\n\n{MARKER_D}\n{t2va.strip()}"


def build_params(item: dict) -> dict:
    return {
        "source_id": item["id"],
        "duration": f"{item['source_duration']}s",
        "h3_duration": f"{item['h3_duration']}s",
        "fps": item["fps"],
        "aspect_ratio": "9:16",
        "resolution": f"{item['width']}x{item['height']}",
        "shot_count": item["shot_count"],
        "action_units": item["action_units"],
    }


async def main() -> None:
    force = "--force" in sys.argv
    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))

    await init_db()
    await seed_admin()

    created = 0
    refreshed = 0
    async with SessionLocal() as db:
        admin = (
            await db.execute(
                select(User).where(User.email == settings.admin_email.lower())
            )
        ).scalar_one_or_none()
        if admin is None:
            raise SystemExit("Admin user was not created. Check SEED_ADMIN settings.")

        for item in manifest["items"]:
            existing_id = await db.scalar(
                select(Prompt.id).where(Prompt.title == item["title"])
            )
            if existing_id is not None:
                if not force:
                    print(f"skip (exists): {item['title']}")
                    continue
                old = await get_prompt_by_id(db, existing_id)
                if old is not None:
                    await delete_prompt(db, old)
                    refreshed += 1

            i2va = (DATA_DIR / item["i2va_file"]).read_text(encoding="utf-8")
            t2va = (DATA_DIR / item["t2va_file"]).read_text(encoding="utf-8")
            video_url = ensure_media(item["video_file"])
            poster_url = ensure_media(item["poster_file"])

            assets = [
                PromptAssetInput(
                    url=poster_url,
                    role=AssetRole.input,
                    media_type=MediaType.image,
                    width=360,
                    height=640,
                    sort_order=0,
                ),
                PromptAssetInput(
                    url=video_url,
                    role=AssetRole.output,
                    media_type=MediaType.video,
                    thumb_url=poster_url,
                    width=item["width"],
                    height=item["height"],
                    duration=item["source_duration"],
                    sort_order=1,
                ),
            ]

            payload = PromptCreate(
                type=PromptType.image_to_video,
                title=item["title"],
                description=item["description"],
                positive_prompt=build_positive_prompt(i2va, t2va),
                negative_prompt=None,
                model=manifest["model"],
                params=build_params(item),
                category=manifest["category"],
                tags=item["tags"],
                assets=assets,
                status=CreateStatus.pending,
                visibility=Visibility.public,
            )
            prompt = await create_prompt(db, admin, payload)
            await review_prompt(db, prompt, action="approve")
            created += 1
            print(f"created: {prompt.title} -> /prompts/{prompt.slug}")

    print(
        f"done, created {created} motion prompt(s), refreshed {refreshed}, "
        f"from {len(manifest['items'])} manifest item(s)"
    )


if __name__ == "__main__":
    asyncio.run(main())
