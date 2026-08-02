"""Prompt construction and the turn that folds a model response into updates."""

import pytest

from app.config import Settings
from app.nda import conversation
from tests.conftest import StubLlm


def test_prompt_says_nothing_is_filled_in_on_the_first_turn() -> None:
    prompt = conversation.build_system_prompt({})

    assert "(nothing filled in yet)" in prompt
    assert "party_a_name" in prompt


def test_prompt_shows_answers_and_the_fields_still_needed() -> None:
    prompt = conversation.build_system_prompt({"purpose": "a joint venture"})

    assert "purpose: a joint venture" in prompt
    assert "venue —" in prompt


def test_prompt_reports_completion_once_every_field_is_answered(
    complete_answers: dict[str, str],
) -> None:
    prompt = conversation.build_system_prompt(complete_answers)

    assert "every field is filled in" in prompt


def test_run_turn_returns_the_reply_and_only_the_new_fields(
    settings: Settings, stub_llm: StubLlm
) -> None:
    stub_llm.respond(
        {
            "reply": "Got it — who is the second party?",
            "party_a_name": "Acme Holdings, Inc.",
            # Untouched fields come back as nulls under the strict schema.
            "party_b_name": None,
            "venue": None,
        }
    )

    turn = conversation.run_turn(
        settings=settings, api_key="key", messages=[{"role": "user", "content": "Acme"}], answers={}
    )

    assert turn.reply == "Got it — who is the second party?"
    assert turn.updates == {"party_a_name": "Acme Holdings, Inc."}


def test_run_turn_drops_a_field_the_model_invented(settings: Settings, stub_llm: StubLlm) -> None:
    stub_llm.respond({"reply": "Noted.", "signing_bonus": "large", "purpose": "a joint venture"})

    turn = conversation.run_turn(
        settings=settings, api_key="key", messages=[{"role": "user", "content": "hi"}], answers={}
    )

    assert turn.updates == {"purpose": "a joint venture"}


def test_run_turn_does_not_report_a_value_that_was_already_known(
    settings: Settings, stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Still Acme.", "party_a_name": "Acme Holdings, Inc."})

    turn = conversation.run_turn(
        settings=settings,
        api_key="key",
        messages=[{"role": "user", "content": "hi"}],
        answers={"party_a_name": "Acme Holdings, Inc."},
    )

    assert turn.updates == {}


def test_run_turn_reports_a_correction_to_a_known_value(
    settings: Settings, stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Updated.", "party_a_name": "Acme Holdings, LLC"})

    turn = conversation.run_turn(
        settings=settings,
        api_key="key",
        messages=[{"role": "user", "content": "it's an LLC"}],
        answers={"party_a_name": "Acme Holdings, Inc."},
    )

    assert turn.updates == {"party_a_name": "Acme Holdings, LLC"}


def test_run_turn_sends_the_system_prompt_ahead_of_the_transcript(
    settings: Settings, stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Hello."})

    conversation.run_turn(
        settings=settings,
        api_key="key",
        messages=[{"role": "user", "content": "hello"}],
        answers={"purpose": "a joint venture"},
    )

    sent = stub_llm.calls[0]
    assert sent["messages"][0]["role"] == "system"
    assert "purpose: a joint venture" in sent["messages"][0]["content"]
    assert sent["messages"][1] == {"role": "user", "content": "hello"}


def test_run_turn_uses_the_configured_model_and_provider(
    settings: Settings, stub_llm: StubLlm
) -> None:
    stub_llm.respond({"reply": "Hello."})

    conversation.run_turn(
        settings=settings, api_key="key", messages=[{"role": "user", "content": "hi"}], answers={}
    )

    assert stub_llm.calls[0]["model"] == settings.llm_model
    assert stub_llm.calls[0]["provider"] == settings.llm_provider


@pytest.mark.parametrize("reply", [None, 42, ""])
def test_run_turn_survives_a_missing_reply(
    settings: Settings, stub_llm: StubLlm, reply: object
) -> None:
    stub_llm.respond({"reply": reply, "purpose": "a joint venture"})

    turn = conversation.run_turn(
        settings=settings, api_key="key", messages=[{"role": "user", "content": "hi"}], answers={}
    )

    assert turn.reply == ""
    assert turn.updates == {"purpose": "a joint venture"}


