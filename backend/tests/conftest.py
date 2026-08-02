"""Shared fixtures. Each test gets its own database and frontend directory."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    """Stands in for the exported frontend, without needing a real Next.js build."""
    directory = tmp_path / "static"
    directory.mkdir()
    (directory / "index.html").write_text("<html>Prelegal</html>")
    (directory / "404.html").write_text("<html>Not found</html>")
    return directory


@pytest.fixture
def settings(tmp_path: Path, static_dir: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Settings]:
    monkeypatch.setenv("PRELEGAL_DB_PATH", str(tmp_path / "data" / "prelegal.db"))
    monkeypatch.setenv("PRELEGAL_STATIC_DIR", str(static_dir))

    get_settings.cache_clear()
    yield get_settings()
    get_settings.cache_clear()


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    """A client for a fully started app — the `with` block runs the lifespan."""
    with TestClient(create_app()) as test_client:
        yield test_client
