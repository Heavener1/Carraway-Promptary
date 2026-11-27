"""Read-only aggregated feed for the motion-study (dance) channel.

The prompts themselves live in the regular `prompts` table so likes, favorites,
comments, search and the existing detail page keep working. Extra editorial
metadata (action timeline, shot structure, usage notes) lives in the bundled
manifest and is merged here, so no schema migration is needed.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.prompt import Prompt
from app.schemas.prompt import PromptStatus, Visibility

router = APIRouter(prefix="/dance", tags=["dance"])

DATA_DIR = Path(__file__).resolve().parents[3] / "scripts" / "data" / "dance"
DANCE_CATEGORY = "动作复刻"
MARKER_C = "----- VERSION C / I2VA -----"
MARKER_D = "----- VERSION D / T2VA -----"


def _split_variants(text: str) -> tuple[str, str]:
    """Split the two prompt variants stored together in positive_prompt."""
    if MARKER_D in text:
        head, tail = text.split(MARKER_D, 1)
        return head.replace(MARKER_C, "").strip(), tail.strip()
    return text.strip(), ""


def _load_manifest() -> tuple[dict[str, dict[str, Any]], dict[str, int]]:
    path = DATA_DIR / "manifest.json"
    if not path.exists():
        return {}, {}
    data = json.loads(path.read_text(encoding="utf-8"))
    items = data.get("items", [])
    return (
        {item["id"]: item for item in items},
        {item["id"]: index for index, item in enumerate(items)},
    )


@router.get("")
async def list_dance(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    by_id, order = _load_manifest()

    stmt = (
        select(Prompt)
        .where(
            Prompt.category == DANCE_CATEGORY,
            Prompt.status == PromptStatus.published.value,
            Prompt.visibility == Visibility.public.value,
        )
        .options(
            selectinload(Prompt.assets),
            selectinload(Prompt.tags),
            selectinload(Prompt.author),
        )
        .order_by(Prompt.published_at.desc(), Prompt.id.desc())
    )
    rows = list((await db.execute(stmt)).scalars().unique().all())

    items: list[dict[str, Any]] = []
    for prompt in rows:
        source_id = str((prompt.params or {}).get("source_id", ""))
        meta = by_id.get(source_id, {})
        video = next(
            (
                asset
                for asset in prompt.assets
                if asset.role == "output" and asset.media_type == "video"
            ),
            None,
        )
        i2va, t2va = _split_variants(prompt.positive_prompt)
        items.append(
            {
                "id": source_id or str(prompt.id),
                "slug": prompt.slug,
                "title": prompt.title,
                "description": prompt.description,
                "model": prompt.model,
                "category": prompt.category,
                "tags": [
                    {"id": str(tag.id), "name": tag.name, "slug": tag.slug}
                    for tag in prompt.tags
                ],
                "video_url": video.url if video else None,
                "poster_url": video.thumb_url if video else None,
                "duration": video.duration if video else meta.get("source_duration"),
                "width": video.width if video else None,
                "height": video.height if video else None,
                "i2va_prompt": i2va,
                "t2va_prompt": t2va,
                "params": prompt.params or {},
                "subtitle": meta.get("subtitle", ""),
                "notes": meta.get("notes", ""),
                "structure": meta.get("structure", ""),
                "posture": meta.get("posture", ""),
                "source_duration": meta.get("source_duration"),
                "h3_duration": meta.get("h3_duration"),
                "shot_count": meta.get("shot_count", 1),
                "action_units": meta.get("action_units", 0),
                "has_vocal": meta.get("has_vocal", False),
                "timeline": meta.get("timeline", []),
                "view_count": prompt.view_count,
                "like_count": prompt.like_count,
            }
        )

    items.sort(key=lambda item: order.get(item["id"], 999))
    return {"items": items, "total": len(items)}
