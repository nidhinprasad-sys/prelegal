"""The drafting conversation endpoint.

Deliberately stateless: the frontend holds the transcript, the chosen document,
and the answers so far, and sends all three with every turn. The database is
wiped on each start and there is no real authentication to scope a stored
conversation to, so a server-side session would add expiry and ownership problems
without buying anything.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.documents import conversation
from app.llm import LlmError
from app.routers.documents import Documents

router = APIRouter(tags=["chat"])

# Bounds that keep one request from growing without limit. A drafting
# conversation runs to a few dozen short messages, well inside these.
MAX_MESSAGES = 100
MAX_MESSAGE_LENGTH = 4000


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)


class ChatRequest(BaseModel):
    """The whole conversation, plus the document as the frontend currently has it."""

    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    #: Empty until the assistant has chosen a document.
    document_type: str = ""
    #: Keyed by field name. Values for fields the document does not have are ignored.
    answers: dict[str, str] = Field(default_factory=dict)


class ChatResponse(BaseModel):
    reply: str
    #: The document in play after this turn. Differs from the request when the
    #: assistant has just chosen or switched one.
    document_type: str
    #: Only the fields this turn changed.
    updates: dict[str, str]


@router.post("/chat")
def create_chat_turn(
    request: ChatRequest,
    documents: Documents,
    settings: Annotated[Settings, Depends(get_settings)],
) -> ChatResponse:
    if not settings.openrouter_api_key:
        raise HTTPException(
            status_code=503,
            detail=(
                "The drafting assistant is not configured: set OPENROUTER_API_KEY. "
                "You can still fill in the form by hand."
            ),
        )

    if not documents:
        raise HTTPException(
            status_code=503,
            detail="No document templates are available, so nothing can be drafted.",
        )

    try:
        turn = conversation.run_turn(
            settings=settings,
            api_key=settings.openrouter_api_key,
            documents=documents,
            messages=[message.model_dump() for message in request.messages],
            document_id=request.document_type,
            answers=request.answers,
        )
    except LlmError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    return ChatResponse(
        reply=turn.reply, document_type=turn.document_id, updates=turn.updates
    )
