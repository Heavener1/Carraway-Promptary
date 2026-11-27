"""Read-only aggregated feed for the image-editing gallery channel.

Prompts live in the regular `prompts` table so likes, favorites, comments,
search and the existing detail page keep working. Editorial metadata (style
family, source section, bundled effect images) comes from the manifest, so no
schema migration is needed.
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

router = APIRouter(prefix="/image-edit", tags=["image-edit"])

DATA_DIR = Path(__file__).resolve().parents[3] / "scripts" / "data" / "image-edit"
EDIT_CATEGORY = "图片编辑"


def _load_manifest() -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    path = DATA_DIR / "manifest.json"
    if not path.exists():
        return {}, []
    data = json.loads(path.read_text(encoding="utf-8"))
    items = data.get("items", [])
    by_section = {str(item["section"]): item for item in items}

    styles: list[dict[str, Any]] = []
    for item in items:
        value = item.get("style_family", "")
        if not value or any(style["value"] == value for style in styles):
            continue
        styles.append(
            {
                "value": value,
                "label": value,
                "label_en": item.get("style_family_en") or value,
                "count": sum(
                    1
                    for other in items
                    if other.get("style_family") == value
                ),
            }
        )
    return by_section, styles


@router.get("")
async def list_image_edits(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    by_section, styles = _load_manifest()

    stmt = (
        select(Prompt)
        .where(
            Prompt.category == EDIT_CATEGORY,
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
        params = prompt.params or {}
        section = str(params.get("source_section", ""))
        meta = by_section.get(section, {})
        images = sorted(
            (
                asset
                for asset in prompt.assets
                if asset.role == "output" and asset.media_type == "image"
            ),
            key=lambda asset: asset.sort_order,
        )
        items.append(
            {
                "id": meta.get("id") or str(prompt.id),
                "slug": prompt.slug,
                "title": prompt.title,
                "description": prompt.description,
                "model": prompt.model,
                "category": prompt.category,
                "tags": [
                    {"id": str(tag.id), "name": tag.name, "slug": tag.slug}
                    for tag in prompt.tags
                ],
                "positive_prompt": prompt.positive_prompt,
                "negative_prompt": prompt.negative_prompt,
                "params": params,
                "images": [
                    {
                        "url": asset.url,
                        "width": asset.width,
                        "height": asset.height,
                    }
                    for asset in images
                ],
                "section": section,
                "style_family": meta.get("style_family", ""),
                "style_family_en": meta.get("style_family_en", ""),
                "prompt_length": len(prompt.positive_prompt),
                "view_count": prompt.view_count,
                "like_count": prompt.like_count,
            }
        )

    def sort_key(item: dict[str, Any]) -> int:
        try:
            return int(item["section"])
        except (TypeError, ValueError):
            return 999

    items.sort(key=sort_key)
    return {"items": items, "total": len(items), "styles": styles}
