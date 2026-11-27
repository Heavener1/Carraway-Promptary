"""Import image-editing prompts collected in D:/code/prompts into Promptary.

Data lives in scripts/data/image-edit/ (manifest.json + images/).
Run with: uv run python scripts/seed_image_edit_prompts.py
Idempotent by title; pass --force to delete and rebuild matching entries.
"""

import argparse
import asyncio
import json
import shutil
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from PIL import Image  # noqa: E402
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
from app.services.prompt_service import create_prompt, review_prompt  # noqa: E402

DATA_DIR = Path(__file__).resolve().parent / "data" / "image-edit"


def store_image_file(path: Path) -> tuple[str, int, int]:
    with Image.open(path) as im:
        width, height = im.size
    now = datetime.now(UTC)
    relative_path = Path(f"{now:%Y/%m}/{uuid.uuid4().hex}{path.suffix.lower()}")
    destination = settings.media_root / relative_path
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, destination)
    return f"{settings.media_url_prefix}/{relative_path.as_posix()}", width, height


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--force",
        action="store_true",
        help="Delete and rebuild entries whose title matches the manifest.",
    )
    args = parser.parse_args()

    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    category = manifest["category"]
    prompt_type = PromptType(manifest["type"])

    await init_db()
    await seed_admin()

    created = 0
    rebuilt = 0
    skipped = 0
    async with SessionLocal() as db:
        admin = (
            await db.execute(
                select(User).where(User.email == settings.admin_email.lower())
            )
        ).scalar_one_or_none()
        if admin is None:
            raise SystemExit("Admin user was not created. Check SEED_ADMIN settings.")

        for item in manifest["items"]:
            existing = await db.scalar(
                select(Prompt).where(Prompt.title == item["title"])
            )
            if existing is not None:
                if not args.force:
                    print(f"skip: {item['title']}")
                    skipped += 1
                    continue
                await db.delete(existing)
                await db.flush()
                rebuilt += 1

            assets: list[PromptAssetInput] = []
            for index, image in enumerate(item.get("images", [])):
                source = DATA_DIR / "images" / image["file"]
                if not source.exists():
                    raise SystemExit(f"missing image asset: {source}")
                url, width, height = store_image_file(source)
                assets.append(
                    PromptAssetInput(
                        url=url,
                        role=AssetRole.output,
                        media_type=MediaType.image,
                        width=width,
                        height=height,
                        sort_order=index,
                    )
                )

            params = dict(item.get("params") or {})
            params["source"] = manifest["source"]
            params["source_section"] = item["section"]

            payload = PromptCreate(
                type=prompt_type,
                title=item["title"],
                description=item["description"],
                positive_prompt=item["prompt"],
                negative_prompt=item.get("negative_prompt"),
                model=item.get("model"),
                params=params,
                category=category,
                tags=item.get("tags", []),
                assets=assets,
                status=CreateStatus.pending,
                visibility=Visibility.public,
            )
            prompt = await create_prompt(db, admin, payload)
            await review_prompt(db, prompt, action="approve")
            created += 1
            print(
                f"created: {prompt.title} "
                f"({len(assets)} image asset(s)) -> /prompts/{prompt.slug}"
            )

    print(
        f"done: created {created}, rebuilt {rebuilt}, "
        f"skipped {skipped} ({category})"
    )


if __name__ == "__main__":
    asyncio.run(main())
