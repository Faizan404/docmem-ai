from fastapi import APIRouter

from app.config import get_settings
from app.db import check_database

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict:
    settings = get_settings()
    return {
        "status": "ok",
        "database": await check_database(),
        "draftModel": settings.draft_model,
        "tracing": settings.tracing_enabled,
    }
