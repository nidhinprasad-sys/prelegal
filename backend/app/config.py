"""Runtime settings, overridable by environment variable so the Docker image and
a local checkout can point at different locations without code changes."""

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent


@dataclass(frozen=True)
class Settings:
    """Where the app keeps its data and finds the built frontend."""

    database_path: Path
    static_dir: Path


def _path_from_env(name: str, default: Path) -> Path:
    value = os.getenv(name)
    return Path(value).expanduser().resolve() if value else default


@lru_cache
def get_settings() -> Settings:
    """Cached so every caller sees the same paths. Tests clear the cache."""
    return Settings(
        # The database is temporary and rebuilt on every start, so it lives in a
        # gitignored directory rather than alongside the source.
        database_path=_path_from_env("PRELEGAL_DB_PATH", BACKEND_DIR / "data" / "prelegal.db"),
        # `next build` with `output: "export"` writes the static site here.
        static_dir=_path_from_env("PRELEGAL_STATIC_DIR", PROJECT_ROOT / "frontend" / "out"),
    )
