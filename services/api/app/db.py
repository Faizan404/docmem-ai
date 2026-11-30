"""Async database engine. Tables arrive with the visits API (Milestone 1, step 6)."""

from functools import lru_cache

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from app.config import get_settings


@lru_cache
def get_engine() -> AsyncEngine:
    return create_async_engine(get_settings().async_database_url, pool_pre_ping=True)


async def check_database() -> str:
    """'ok' or a short error, for the health endpoint."""
    try:
        async with get_engine().connect() as conn:
            await conn.execute(text("select 1"))
        return "ok"
    except Exception as exc:  # noqa: BLE001 - health check reports any failure
        return f"error: {type(exc).__name__}"
