"""Application entry point: `uvicorn app.main:app`."""

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI

from app.config import get_settings
from app.database import init_db
from app.routers import chat, documents, health
from app.static import mount_frontend


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Rebuilds the database on every start, per the disposable-database design."""
    init_db(get_settings().database_path)
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="Prelegal", version="0.1.0", lifespan=lifespan)

    app.include_router(health.router, prefix="/api")
    app.include_router(documents.router, prefix="/api")
    app.include_router(chat.router, prefix="/api")
    # Always last: the frontend is mounted at the root and matches everything left.
    mount_frontend(app, get_settings().static_dir)

    return app


app = create_app()
