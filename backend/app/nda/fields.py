"""The fillable fields of the Mutual NDA.

The catalogue below is the single source of truth on this side of the wire: it
generates the JSON schema the model must answer with, the field descriptions in
the prompt, and the filter that drops anything the model invents. The frontend
mirrors these names in `lib/nda/chat.ts`, which maps them onto `NdaFormData`.

Values are carried as strings throughout, matching the frontend form state, so
nothing has to agree on how to spell a number or a date across two languages.
"""

from dataclasses import dataclass

ENTITY_TYPES = ("corporation", "llc", "partnership", "individual")


@dataclass(frozen=True)
class Field:
    """One fillable field, as the model sees it."""

    name: str
    #: Written for the model, not the user — it is the whole of what the model
    #: knows about this field beyond its name.
    description: str
    #: When set, the model may only answer with one of these values.
    choices: tuple[str, ...] | None = None
    #: False for fields the document can be produced without.
    required: bool = True


def _party_fields(letter: str, label: str) -> tuple[Field, ...]:
    return (
        Field(f"party_{letter}_name", f"Full legal name of the {label} party, e.g. 'Acme Holdings, Inc.'"),
        Field(
            f"party_{letter}_entity_type",
            f"What kind of legal person the {label} party is.",
            choices=ENTITY_TYPES,
        ),
        Field(
            f"party_{letter}_jurisdiction",
            f"State or country the {label} party is incorporated in, e.g. 'Delaware'. "
            "Not applicable when that party is an individual.",
        ),
        Field(f"party_{letter}_address", f"Full postal address of the {label} party."),
    )


FIELDS: tuple[Field, ...] = (
    *_party_fields("a", "first"),
    *_party_fields("b", "second"),
    Field("effective_date", "The date the agreement takes effect, as YYYY-MM-DD."),
    Field(
        "purpose",
        "Why the parties are exchanging confidential information, phrased to follow "
        "'The Parties wish to explore ...', e.g. 'a potential commercial partnership between the Parties'.",
    ),
    Field(
        "confidentiality_term_years",
        "How many years the confidentiality obligations survive, as a whole number "
        "between 1 and 50 written in digits, e.g. '3'.",
    ),
    Field("governing_law", "The law the agreement is governed by, e.g. 'the State of Delaware'."),
    Field("venue", "Where disputes will be heard, e.g. 'Wilmington, Delaware'."),
)

FIELD_NAMES: frozenset[str] = frozenset(field.name for field in FIELDS)

#: Field names indexed by party letter, for the individual-jurisdiction rule below.
_JURISDICTION_FIELDS = {"a": "party_a_jurisdiction", "b": "party_b_jurisdiction"}
_ENTITY_TYPE_FIELDS = {"a": "party_a_entity_type", "b": "party_b_entity_type"}

Answers = dict[str, str]


def clean(values: dict[str, str]) -> Answers:
    """Keeps only known fields with non-blank values, and only allowed choices.

    Applied to both the answers the frontend sends up and the updates the model
    sends back, so no downstream code has to wonder whether a key is real.
    """
    allowed_choices = {field.name: field.choices for field in FIELDS if field.choices}

    cleaned: Answers = {}
    for name, value in values.items():
        if name not in FIELD_NAMES or not isinstance(value, str):
            continue

        trimmed = value.strip()
        if not trimmed:
            continue

        choices = allowed_choices.get(name)
        if choices and trimmed not in choices:
            continue

        cleaned[name] = trimmed

    return cleaned


def missing_fields(answers: Answers) -> list[str]:
    """Names the required fields still unanswered, in catalogue order.

    This drives the prompt only — it tells the assistant what to ask about next.
    The frontend's `validate()` remains the authority on whether a document can
    be produced, so the two are allowed to disagree without breaking anything.
    """
    skipped = {
        _JURISDICTION_FIELDS[letter]
        # An individual has no jurisdiction of incorporation, matching the field
        # the frontend form hides for that entity type.
        for letter in ("a", "b")
        if answers.get(_ENTITY_TYPE_FIELDS[letter]) == "individual"
    }

    return [
        field.name
        for field in FIELDS
        if field.required and field.name not in skipped and not answers.get(field.name)
    ]


def turn_schema() -> dict[str, object]:
    """The JSON schema for one assistant turn: prose for the user, plus any fields it learned.

    Every field is nullable and listed as required, which is what strict
    structured-output modes demand: the model says `null` for anything this turn
    did not establish rather than omitting the key.
    """
    properties: dict[str, object] = {
        "reply": {
            "type": "string",
            "description": "The message shown to the user. Plain prose, never JSON.",
        }
    }

    for field in FIELDS:
        value_schema: dict[str, object] = {"type": ["string", "null"], "description": field.description}
        if field.choices:
            value_schema["enum"] = [*field.choices, None]
        properties[field.name] = value_schema

    return {
        "type": "object",
        "properties": properties,
        "required": ["reply", *(field.name for field in FIELDS)],
        "additionalProperties": False,
    }
