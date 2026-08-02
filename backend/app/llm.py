"""The only module that talks to a language model.

Everything above this layer deals in plain dictionaries, so the choice of
gateway, model, and inference provider stays replaceable and the rest of the app
stays testable without a network.
"""

import json
import logging
from typing import Any

logger = logging.getLogger(__name__)

# Generous enough for a cold route through OpenRouter, short enough that a stuck
# request surfaces as an error rather than a hung chat box.
REQUEST_TIMEOUT_SECONDS = 60.0


class LlmError(RuntimeError):
    """The model could not be reached, or answered with something unusable."""


def complete_json(
    *,
    model: str,
    api_key: str,
    provider: str,
    messages: list[dict[str, str]],
    schema_name: str,
    schema: dict[str, Any],
) -> dict[str, Any]:
    """Runs one completion constrained to `schema` and returns the parsed object.

    Raises `LlmError` for every failure mode — transport, refusal, and malformed
    JSON alike — so callers have a single exception to handle.
    """
    # Imported here rather than at module scope: litellm pulls in a large
    # dependency tree and costs seconds to import, which would be paid on every
    # app start and in every test run that never reaches this function.
    import litellm

    # litellm narrates provider selection at INFO level on every call.
    litellm.suppress_debug_info = True

    try:
        response = litellm.completion(
            model=model,
            api_key=api_key,
            messages=messages,
            response_format={
                "type": "json_schema",
                "json_schema": {"name": schema_name, "strict": True, "schema": schema},
            },
            # OpenRouter would otherwise route to whichever host is cheapest or
            # free; pinning the provider is what makes the latency predictable.
            extra_body={"provider": {"order": [provider], "allow_fallbacks": False}},
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
    except Exception as error:
        # litellm raises a wide family of provider-specific exceptions, and the
        # caller can do nothing different for any of them.
        logger.exception("Completion request to %s failed.", model)
        raise LlmError(f"The model could not be reached: {error}") from error

    content = _first_message_content(response)
    if not content:
        raise LlmError("The model returned an empty response.")

    try:
        parsed = json.loads(content)
    except json.JSONDecodeError as error:
        raise LlmError("The model returned a response that was not valid JSON.") from error

    if not isinstance(parsed, dict):
        raise LlmError("The model returned JSON that was not an object.")

    return parsed


def _first_message_content(response: Any) -> str | None:
    """Reads the assistant text out of a completion.

    Defensive at every step: a filtered or truncated response can arrive with no
    choices, or a choice carrying no message, and neither should surface as an
    AttributeError from inside the client library.
    """
    choices = getattr(response, "choices", None) or []
    if not choices:
        return None

    message = getattr(choices[0], "message", None)
    content = getattr(message, "content", None)

    return content if isinstance(content, str) else None
