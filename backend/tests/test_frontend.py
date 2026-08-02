"""Serving the exported frontend alongside the API."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app


def test_root_serves_the_frontend(client: TestClient) -> None:
    response = client.get("/")

    assert response.status_code == 200
    assert "Prelegal" in response.text


def test_static_assets_are_served(client: TestClient, static_dir: Path) -> None:
    (static_dir / "_next").mkdir()
    (static_dir / "_next" / "app.js").write_text("console.log('hi');")

    response = client.get("/_next/app.js")

    assert response.status_code == 200
    assert response.text == "console.log('hi');"


def test_unknown_page_returns_the_frontend_error_page(client: TestClient) -> None:
    response = client.get("/no-such-page")

    assert response.status_code == 404
    assert "Not found" in response.text


def test_api_still_works_without_a_frontend_build(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Running the backend on its own, e.g. against `next dev`, must not crash."""
    monkeypatch.setenv("PRELEGAL_DB_PATH", str(tmp_path / "prelegal.db"))
    monkeypatch.setenv("PRELEGAL_STATIC_DIR", str(tmp_path / "missing"))
    get_settings.cache_clear()

    try:
        with TestClient(create_app()) as client:
            assert client.get("/api/health").status_code == 200
            assert client.get("/").status_code == 404
    finally:
        get_settings.cache_clear()
