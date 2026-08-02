"""Prompt construction and the turn that folds a model response into updates."""

from app.config import Settings
from app.documents import conversation, registry
from app.documents.registry import Document

from tests.conftest import StubLlm

MESSAGES = [{"role": "user", "content": "hello"}]


def turn(settings: Settings, documents: tuple[Document, ...], **kwargs: object):
    defaults = {"messages": MESSAGES, "document_id": "", "answers": {}}
    return conversation.run_turn(
        settings=settings, api_key="key", documents=documents, **{**defaults, **kwargs}
    )


# --------------------------------------------------------------------------
# The prompt
# --------------------------------------------------------------------------


def test_the_prompt_lists_every_document(documents: tuple[Document, ...]) -> None:
    prompt = conversation.build_system_prompt(documents, None, {})

    for document in documents:
        assert document.id in prompt


def test_the_prompt_marks_an_addendum_in_the_catalogue(documents: tuple[Document, ...]) -> None:
    """The model has to know an addendum is one at the moment it recommends it.

    That is a turn before the chosen-document section exists, so the relationship
    has to be on the catalogue line itself.
    """
    catalogue_section = conversation.build_system_prompt(documents, None, {}).split(
        "Choosing the document:"
    )[0]

    assert "supplements a Cloud Service Agreement" in catalogue_section


def test_the_prompt_says_nothing_is_chosen_yet(documents: tuple[Document, ...]) -> None:
    prompt = conversation.build_system_prompt(documents, None, {})

    assert "No document is selected yet" in prompt


def test_the_prompt_shows_the_chosen_document_and_its_fields(
    documents: tuple[Document, ...], nda: Document
) -> None:
    prompt = conversation.build_system_prompt(documents, nda, {})

    assert "Currently drafting: Mutual Non-Disclosure Agreement" in prompt
    assert "Governing Law" in prompt
    assert "(nothing filled in yet)" in prompt


def test_the_prompt_separates_answered_from_missing(
    documents: tuple[Document, ...], nda: Document
) -> None:
    prompt = conversation.build_system_prompt(documents, nda, {"Governing Law": "Delaware"})

    assert "Governing Law: Delaware" in prompt
    assert "Still needed:" in prompt


def test_the_prompt_reports_completion(
    documents: tuple[Document, ...], nda: Document, complete_answers: dict[str, str]
) -> None:
    prompt = conversation.build_system_prompt(documents, nda, complete_answers)

    assert "every required field is filled in" in prompt


def test_the_prompt_marks_optional_fields(documents: tuple[Document, ...]) -> None:
    csa = registry.find(documents, "cloud-service-agreement")
    assert csa is not None

    assert "(optional)" in conversation.build_system_prompt(documents, csa, {})


# --------------------------------------------------------------------------
# The response schema
# --------------------------------------------------------------------------


def test_the_schema_offers_every_document_and_null(
    documents: tuple[Document, ...], nda: Document
) -> None:
    schema = conversation.turn_schema(nda, [d.id for d in documents])
    document_type = schema["properties"]["document_type"]

    assert set(document_type["enum"]) == {d.id for d in documents} | {None}


def test_the_schema_carries_the_chosen_document_fields(nda: Document) -> None:
    schema = conversation.turn_schema(nda, ["mutual-nda"])

    for field in nda.fields:
        assert field.name in schema["properties"]
    # Strict structured output needs every property required and nullable.
    assert set(schema["required"]) == {"reply", "document_type", *(f.name for f in nda.fields)}
    assert schema["additionalProperties"] is False


def test_the_schema_has_no_fields_before_a_document_is_chosen() -> None:
    schema = conversation.turn_schema(None, ["mutual-nda"])

    assert set(schema["properties"]) == {"reply", "document_type"}


# --------------------------------------------------------------------------
# Running a turn
# --------------------------------------------------------------------------


def test_a_turn_reports_the_document_the_model_chose(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "A mutual NDA fits.", "document_type": "mutual-nda"})

    result = turn(settings, documents)

    assert result.document_id == "mutual-nda"
    assert result.reply == "A mutual NDA fits."


def test_a_turn_keeps_the_current_document_when_the_model_names_none(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Which state?", "document_type": None})

    assert turn(settings, documents, document_id="mutual-nda").document_id == "mutual-nda"


def test_a_turn_ignores_a_document_the_product_does_not_have(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Here you go.", "document_type": "employment-contract"})

    assert turn(settings, documents, document_id="mutual-nda").document_id == "mutual-nda"


def test_a_turn_returns_only_the_fields_it_learned(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond(
        {
            "reply": "Noted.",
            "document_type": "mutual-nda",
            "Governing Law": "the State of Delaware",
            # Untouched fields come back as nulls under the strict schema.
            "Jurisdiction": None,
        }
    )

    assert turn(settings, documents, document_id="mutual-nda").updates == {
        "Governing Law": "the State of Delaware"
    }


def test_a_turn_drops_a_field_the_document_does_not_have(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond(
        {"reply": "Noted.", "document_type": "mutual-nda", "Target Uptime": "99.9%"}
    )

    assert turn(settings, documents, document_id="mutual-nda").updates == {}


def test_a_turn_does_not_repeat_a_value_already_known(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond(
        {"reply": "Still Delaware.", "document_type": "mutual-nda", "Governing Law": "Delaware"}
    )

    result = turn(
        settings, documents, document_id="mutual-nda", answers={"Governing Law": "Delaware"}
    )

    assert result.updates == {}


def test_a_turn_reports_a_correction(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond(
        {"reply": "Updated.", "document_type": "mutual-nda", "Governing Law": "New York"}
    )

    result = turn(
        settings, documents, document_id="mutual-nda", answers={"Governing Law": "Delaware"}
    )

    assert result.updates == {"Governing Law": "New York"}


def test_no_fields_are_collected_on_the_turn_that_chooses_a_document(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    """The schema was built before a document existed, so it had no field properties."""
    stub_llm.respond(
        {"reply": "An NDA it is.", "document_type": "mutual-nda", "Governing Law": "Delaware"}
    )

    result = turn(settings, documents)

    assert result.document_id == "mutual-nda"
    assert result.updates == {}


def test_a_turn_survives_a_missing_reply(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": None, "document_type": "mutual-nda"})

    assert turn(settings, documents).reply == ""


def test_a_turn_sends_the_system_prompt_ahead_of_the_transcript(
    settings: Settings, documents: tuple[Document, ...], stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Hello.", "document_type": None})

    turn(settings, documents)

    sent = stub_llm.calls[0]["messages"]
    assert sent[0]["role"] == "system"
    assert sent[1] == MESSAGES[0]


def test_clean_keeps_shared_answers_when_the_document_changes(
    documents: tuple[Document, ...], nda: Document
) -> None:
    """Switching document should not restart the interview.

    A Pilot Agreement and an NDA both have a Governing Law, so that answer
    survives; the NDA's Purpose has nowhere to go in a Pilot Agreement.
    """
    pilot = registry.find(documents, "pilot-agreement")
    assert pilot is not None

    carried = conversation.clean(
        pilot, {"Governing Law": "Delaware", "Purpose": "evaluating a partnership"}
    )

    assert carried == {"Governing Law": "Delaware"}
    assert "Purpose" in {field.name for field in nda.fields}
