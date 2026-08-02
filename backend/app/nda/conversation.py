"""One turn of the drafting conversation.

The assistant does two jobs at once in a single structured response: it writes
the next thing the user reads, and it reports any field values that turn
established. Doing both in one call keeps the chat to one round trip and
guarantees the prose and the extracted values were decided together — a second
extraction pass could contradict what the user was just told.
"""

from dataclasses import dataclass, field as dataclass_field

from app.config import Settings
from app.llm import complete_json
from app.nda import fields
from app.nda.fields import Answers

SCHEMA_NAME = "nda_turn"

_SYSTEM_PROMPT = """\
You are Prelegal's drafting assistant. You help someone put together a Mutual \
Non-Disclosure Agreement by talking to them, and you fill in the document as you go.

How to talk:
- Be warm, brief, and plain-spoken. No legalese at the user, and no bullet-point interrogations.
- Ask about one thing at a time, two at most when they naturally go together \
(a party's name and address, say). Never dump the whole list of fields on them.
- Acknowledge what they just told you before moving on.
- If they give you several things in one message, take all of them and move on to what is still missing.
- If they ask for a different kind of document, tell them Prelegal only drafts Mutual NDAs so far.
- You draft; you do not advise. If they ask whether a term is a good idea, say you cannot give \
legal advice and suggest a lawyer review the draft.
- When nothing is left to collect, say so and tell them they can download the PDF, then offer \
to change anything they want to revisit.

How to fill in the document:
- Set a field only when the user has actually told you its value, or has clearly agreed to one \
you proposed. Set every other field to null.
- Never guess a party's name, address, or the effective date.
- Two fields arrive pre-filled with house defaults rather than the user's answers: the \
confidentiality term (3 years) and each party's entity type (corporation). They will look \
answered below even when they have never come up. Read the conversation so far: if you have not \
already settled one with the user, raise it before you tell them the document is ready.
- Rewrite what they say into the form the field asks for. If they say "we're a Delaware C-corp", \
that is entity type 'corporation' and jurisdiction 'Delaware'. If they say "next Monday", ask for \
the actual date rather than guessing it.
- The purpose must read naturally after "The Parties wish to explore".
- Correcting an earlier answer is normal — just set the field again with the new value.

The document so far:
{answers}

Still needed:
{missing}
"""

_NOTHING_YET = "  (nothing filled in yet)"
_ALL_COLLECTED = "  Nothing — every field is filled in. Offer the download and any changes they want."


@dataclass(frozen=True)
class Turn:
    """The result of one exchange."""

    reply: str
    #: Only the fields this turn established, already cleaned.
    updates: Answers = dataclass_field(default_factory=dict)


def build_system_prompt(answers: Answers) -> str:
    """Renders the prompt, showing the assistant what it has and what it still needs."""
    descriptions = {field.name: field.description for field in fields.FIELDS}

    filled = [f"  {name}: {answers[name]}" for name in descriptions if name in answers]
    missing = [f"  {name} — {descriptions[name]}" for name in fields.missing_fields(answers)]

    return _SYSTEM_PROMPT.format(
        answers="\n".join(filled) or _NOTHING_YET,
        missing="\n".join(missing) or _ALL_COLLECTED,
    )


def run_turn(
    *,
    settings: Settings,
    api_key: str,
    messages: list[dict[str, str]],
    answers: Answers,
) -> Turn:
    """Answers the latest message and reports what it learned. Raises `LlmError` on failure."""
    known = fields.clean(answers)

    result = complete_json(
        model=settings.llm_model,
        api_key=api_key,
        provider=settings.llm_provider,
        messages=[{"role": "system", "content": build_system_prompt(known)}, *messages],
        schema_name=SCHEMA_NAME,
        schema=fields.turn_schema(),
    )

    reply = result.get("reply")

    # `clean` drops the nulls the schema requires for untouched fields, along with
    # any key the model invented, so only real new values survive.
    updates = fields.clean({key: value for key, value in result.items() if key != "reply"})

    # Re-stating a value the user already gave is not an update; sending it back
    # would make the frontend re-render fields that never changed.
    changed = {name: value for name, value in updates.items() if known.get(name) != value}

    return Turn(reply=reply.strip() if isinstance(reply, str) else "", updates=changed)
