"""Runtime settings, overridable by environment variable so the Docker image and
a local checkout can point at different locations without code changes."""

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent


# OpenRouter model id. Cerebras serves it fast enough that the chat can wait for
# a whole structured response rather than streaming one.
DEFAULT_LLM_MODEL = "openrouter/openai/gpt-oss-120b"
DEFAULT_LLM_PROVIDER = "Cerebras"


@dataclass(frozen=True)
class Settings:
    """Where the app keeps its data, finds the built frontend, and reaches the model."""

    database_path: Path
    static_dir: Path
    templates_dir: Path
    catalog_path: Path
    # Absent in a checkout with no .env; the chat endpoint reports that as a 503
    # rather than letting the app fail to start.
    openrouter_api_key: str | None
    llm_model: str
    llm_provider: str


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
        # The Common Paper templates and the catalogue describing them. Both are
        # read-only inputs copied into the image alongside the code.
        templates_dir=_path_from_env("PRELEGAL_TEMPLATES_DIR", PROJECT_ROOT / "templates"),
        catalog_path=_path_from_env("PRELEGAL_CATALOG_PATH", PROJECT_ROOT / "catalog.json"),
        openrouter_api_key=os.getenv("OPENROUTER_API_KEY") or None,
        llm_model=os.getenv("PRELEGAL_LLM_MODEL") or DEFAULT_LLM_MODEL,
        llm_provider=os.getenv("PRELEGAL_LLM_PROVIDER") or DEFAULT_LLM_PROVIDER,
    )
