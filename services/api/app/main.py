from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import get_engine
from app.routers import drafting, health


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await get_engine().dispose()
    if get_settings().tracing_enabled:
        from langfuse import get_client

        get_client().flush()  # send buffered traces before exit


settings = get_settings()

app = FastAPI(
    title="DocMem API",
    version="0.1.0",
    description="Turns consultation transcripts into grounded clinical notes.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(drafting.router)
