"""Shared fixtures. Each test gets its own database, frontend directory, and stub model."""

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.nda import fields

TEST_API_KEY = "test-openrouter-key"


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
    monkeypatch.setenv("OPENROUTER_API_KEY", TEST_API_KEY)

    get_settings.cache_clear()
    yield get_settings()
    get_settings.cache_clear()


@pytest.fixture
def settings_without_api_key(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> Iterator[Settings]:
    """Stands in for a checkout with no .env, where the chat cannot run."""
    monkeypatch.delenv("OPENROUTER_API_KEY")

    get_settings.cache_clear()
    yield get_settings()
    get_settings.cache_clear()


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    """A client for a fully started app — the `with` block runs the lifespan."""
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture
def client_without_api_key(settings_without_api_key: Settings) -> Iterator[TestClient]:
    with TestClient(create_app()) as test_client:
        yield test_client


class StubLlm:
    """Stands in for the model, recording what it was asked and replaying a fixed answer.

    Patched in at `app.llm.complete_json`, the seam every caller goes through, so
    nothing in a test run imports litellm or reaches the network.
    """

    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self._content = "{}"
        self._error: str | None = None

    def respond(self, payload: dict[str, Any]) -> None:
        """Answers with `payload` serialised, as a schema-abiding model would."""
        self._content = json.dumps(payload)
        self._error = None

    def respond_with_text(self, text: str) -> None:
        """Answers with something that is not JSON at all."""
        self._content = text
        self._error = None

    def fail(self, message: str) -> None:
        """Fails the way an unreachable or misbehaving provider does."""
        self._error = message

    def __call__(self, **kwargs: Any) -> dict[str, Any]:
        from app.llm import LlmError

        self.calls.append(kwargs)

        if self._error is not None:
            raise LlmError(self._error)

        try:
            parsed = json.loads(self._content)
        except json.JSONDecodeError as error:
            raise LlmError("The model returned a response that was not valid JSON.") from error

        if not isinstance(parsed, dict):
            raise LlmError("The model returned JSON that was not an object.")

        return parsed


@pytest.fixture
def stub_llm(monkeypatch: pytest.MonkeyPatch) -> StubLlm:
    stub = StubLlm()
    # Patched where it is used, not where it is defined: `conversation` imported
    # the name at module load, so rebinding `app.llm.complete_json` alone would
    # leave the real function in place.
    monkeypatch.setattr("app.nda.conversation.complete_json", stub)
    return stub


@pytest.fixture
def complete_answers() -> dict[str, str]:
    """Every required field answered, for tests about the finished state."""
    return {field.name: "corporation" if field.choices else "something" for field in fields.FIELDS}
