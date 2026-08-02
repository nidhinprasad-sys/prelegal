"""One turn of the drafting conversation, across every document type.

The assistant does three jobs in a single structured response: it chooses (or
keeps) the document type, it writes what the user reads, and it reports the field
values that turn established. Doing all three in one call keeps the chat to one
round trip and guarantees the prose and the extracted values were decided
together — a second pass could contradict what the user was just told.

The response schema is built per turn from the selected document's own fields, so
the model can only answer with values that document actually has.
"""

from dataclasses import dataclass, field as dataclass_field

from app.config import Settings
from app.llm import complete_json
from app.documents.registry import Document, find

SCHEMA_NAME = "drafting_turn"

#: Slot values are free text; the document's own prose supplies the units and the
#: legal effect, so constraining them further would only make the model refuse
#: reasonable answers.
_ANSWER_SCHEMA = {"type": ["string", "null"]}

_SYSTEM_PROMPT = """\
You are Prelegal's drafting assistant. You work out which legal agreement someone \
needs, then fill it in by talking to them.

Documents you can draft:
{catalogue}

Choosing the document:
- If it is not yet clear what they need, ask what they are trying to do — not which \
template they want. Most people describe a situation, not a document name.
- Set document_type as soon as you are confident, and say which document you have picked \
and why in one short sentence.
- If they ask for something not on the list, say plainly that Prelegal cannot draft that \
one, then offer the closest thing on the list and explain what it would and would not \
cover. Do not invent a document. Examples: an employment contract or an offer letter is \
not on the list; a mutual NDA is the nearest fit for protecting a conversation.
- Some documents supplement another agreement rather than standing alone. If they pick \
one of those, say what it attaches to.
- If they change their mind, set document_type to the new document. Answers that both \
documents share are kept; the rest start empty.

How to talk:
- Be warm, brief, and plain-spoken. No legalese at the user, and no bullet-point interrogations.
- Ask about one thing at a time, two at most when they naturally go together.
- Acknowledge what they just told you before moving on.
- If they give you several things at once, take all of them and move on to what is missing.
- You draft; you do not advise. If they ask whether a term is a good idea, say you cannot \
give legal advice and suggest a lawyer review the draft.
- When nothing required is left, say so and tell them they can download the PDF.

Filling in the document:
- Set a field only when the user has told you its value or clearly agreed to one you \
proposed. Set every other field to null.
- Never guess a party's name or a date.
- Rewrite what they say into the form the field asks for. If they say "next Monday", ask \
for the actual date rather than guessing it.
- Optional fields are genuinely optional. "None" is a normal answer for things like \
additional warranties — offer that rather than pressing.
- Correcting an earlier answer is normal; just set the field again.
{document}"""

_NO_DOCUMENT = """
No document is selected yet. Work out which one they need, and leave every field null \
until you have set document_type."""

_DOCUMENT = """
Currently drafting: {name}
{supplements}
Fields for this document:
{fields}

Filled in so far:
{answers}

Still needed:
{missing}"""

_NOTHING_YET = "  (nothing filled in yet)"
_ALL_COLLECTED = "  Nothing — every required field is filled in. Offer the download."


@dataclass(frozen=True)
class Turn:
    """The result of one exchange."""

    reply: str
    #: The document in play after this turn, empty while none is chosen.
    document_id: str = ""
    #: Only the fields this turn established, already filtered to the document.
    updates: dict[str, str] = dataclass_field(default_factory=dict)


def clean(document: Document, values: dict[str, str]) -> dict[str, str]:
    """Keeps only non-blank values for fields this document actually has.

    This is also what carries answers across a change of document: Effective Date,
    Governing Law, Chosen Courts and the party names recur throughout these
    agreements, so switching part-way keeps what still applies and drops the rest
    rather than restarting the interview.
    """
    known = {field.name for field in document.fields}

    return {
        name: value.strip()
        for name, value in values.items()
        if name in known and isinstance(value, str) and value.strip()
    }


def missing_fields(document: Document, answers: dict[str, str]) -> list[str]:
    """Required fields still unanswered, in the document's own field order."""
    return [field.name for field in document.required_fields if not answers.get(field.name)]


def turn_schema(document: Document | None, document_ids: list[str]) -> dict[str, object]:
    """The response schema for one turn.

    Every property is required and nullable, which is what strict structured
    output modes demand: the model says `null` for anything it did not establish
    rather than omitting the key.
    """
    properties: dict[str, object] = {
        "reply": {
            "type": "string",
            "description": "The message shown to the user. Plain prose, never JSON.",
        },
        "document_type": {
            "type": ["string", "null"],
            "enum": [*document_ids, None],
            "description": "The document being drafted. Null only while none has been chosen.",
        },
    }

    field_names: list[str] = []
    if document is not None:
        for field in document.fields:
            properties[field.name] = {**_ANSWER_SCHEMA, "description": field.description}
            field_names.append(field.name)

    return {
        "type": "object",
        "properties": properties,
        "required": ["reply", "document_type", *field_names],
        "additionalProperties": False,
    }


def build_system_prompt(documents: tuple[Document, ...], document: Document | None, answers: dict[str, str]) -> str:
    """Renders the prompt: the catalogue, plus the state of the chosen document."""
    return _SYSTEM_PROMPT.format(
        catalogue="\n".join(_catalogue_entry(documents, doc) for doc in documents),
        document=_document_section(documents, document, answers),
    )


def _catalogue_entry(documents: tuple[Document, ...], document: Document) -> str:
    """One line per document, naming what it supplements.

    The relationship belongs here rather than only in the chosen-document section:
    the model has to know an addendum is an addendum at the moment it recommends
    one, which is a turn before that section exists.
    """
    entry = f"- {document.id}: {document.spec.name} — {document.spec.description}"

    if document.spec.supplements:
        parent = find(documents, document.spec.supplements)
        entry += (
            f" NOTE: supplements a {parent.spec.name if parent else document.spec.supplements}; "
            "it does not stand alone."
        )

    return entry


def _document_section(
    documents: tuple[Document, ...], document: Document | None, answers: dict[str, str]
) -> str:
    if document is None:
        return _NO_DOCUMENT

    supplements = ""
    if document.spec.supplements:
        parent = find(documents, document.spec.supplements)
        name = parent.spec.name if parent else document.spec.supplements
        supplements = f"This supplements a {name}; it does not stand alone.\n"

    fields = "\n".join(
        f"  {field.name}{'' if field.required else ' (optional)'} — {field.description}"
        for field in document.fields
    )
    filled = [f"  {field.name}: {answers[field.name]}" for field in document.fields if field.name in answers]
    missing = missing_fields(document, answers)

    return _DOCUMENT.format(
        name=document.spec.name,
        supplements=supplements,
        fields=fields,
        answers="\n".join(filled) or _NOTHING_YET,
        missing="\n".join(f"  {name}" for name in missing) or _ALL_COLLECTED,
    )


def run_turn(
    *,
    settings: Settings,
    api_key: str,
    documents: tuple[Document, ...],
    messages: list[dict[str, str]],
    document_id: str,
    answers: dict[str, str],
) -> Turn:
    """Answers the latest message and reports what it learned. Raises `LlmError` on failure."""
    document = find(documents, document_id) if document_id else None
    known = clean(document, answers) if document else {}

    result = complete_json(
        model=settings.llm_model,
        api_key=api_key,
        provider=settings.llm_provider,
        messages=[
            {"role": "system", "content": build_system_prompt(documents, document, known)},
            *messages,
        ],
        schema_name=SCHEMA_NAME,
        schema=turn_schema(document, [doc.id for doc in documents]),
    )

    reply = result.get("reply")
    chosen = result.get("document_type")
    selected = find(documents, chosen) if isinstance(chosen, str) else None

    # The model may only answer with fields of the document that was in play when
    # the schema was built. On a switch the new document's fields are collected
    # next turn, once the schema includes them.
    updates: dict[str, str] = {}
    if document is not None:
        candidates = clean(document, {k: v for k, v in result.items() if isinstance(v, str)})
        # Re-stating a known value is not an update; sending it back would make
        # the frontend re-render fields that never changed.
        updates = {name: value for name, value in candidates.items() if known.get(name) != value}

    return Turn(
        reply=reply.strip() if isinstance(reply, str) else "",
        document_id=selected.id if selected else document_id,
        updates=updates,
    )
