"""Hosting of the statically exported Next.js frontend from the API process."""

import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

logger = logging.getLogger(__name__)

_API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"]


def mount_frontend(app: FastAPI, static_dir: Path) -> None:
    """Serves the exported frontend from the application root.

    Must be called after the API routers are registered: routes are matched in
    registration order, so the root mount would otherwise shadow /api.
    """

    # Without this, an unmatched /api path would fall through to the frontend and
    # answer an API call with an HTML error page.
    @app.api_route("/api/{path:path}", methods=_API_METHODS, include_in_schema=False)
    async def unknown_api_route(path: str) -> None:
        raise HTTPException(status_code=404, detail=f"Unknown API endpoint: /api/{path}")

    if not static_dir.is_dir():
        # Expected while developing against `next dev`; the API still works.
        logger.warning("No frontend build at %s — serving the API only.", static_dir)
        return

    app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
