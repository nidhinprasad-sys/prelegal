"""The field catalogue: cleaning, the missing-field rule, and the generated schema."""

from app.nda import fields


def test_clean_keeps_known_fields_and_trims_them() -> None:
    assert fields.clean({"purpose": "  a joint venture  "}) == {"purpose": "a joint venture"}


def test_clean_drops_unknown_and_empty_values() -> None:
    cleaned = fields.clean(
        {
            "purpose": "a joint venture",
            "party_a_name": "   ",
            "favourite_colour": "blue",
        }
    )

    assert cleaned == {"purpose": "a joint venture"}


def test_clean_drops_non_string_values() -> None:
    # The model is schema-constrained to strings and nulls, but nulls arrive for
    # every field it did not fill in.
    assert fields.clean({"purpose": None, "party_a_name": 7}) == {}  # type: ignore[dict-item]


def test_clean_rejects_a_choice_outside_the_allowed_set() -> None:
    values = {"party_a_entity_type": "sole trader", "party_b_entity_type": "llc"}

    assert fields.clean(values) == {"party_b_entity_type": "llc"}


def test_missing_fields_lists_everything_when_nothing_is_answered() -> None:
    assert fields.missing_fields({}) == [field.name for field in fields.FIELDS]


def test_missing_fields_omits_what_has_been_answered() -> None:
    missing = fields.missing_fields({"purpose": "a joint venture", "venue": "Wilmington, Delaware"})

    assert "purpose" not in missing
    assert "venue" not in missing
    assert "party_a_name" in missing


def test_an_individual_is_not_asked_for_a_jurisdiction() -> None:
    missing = fields.missing_fields({"party_a_entity_type": "individual"})

    assert "party_a_jurisdiction" not in missing
    # The other party is still a company, so its jurisdiction is still required.
    assert "party_b_jurisdiction" in missing


def test_turn_schema_requires_every_field_so_strict_mode_accepts_it() -> None:
    schema = fields.turn_schema()

    assert schema["additionalProperties"] is False
    assert set(schema["required"]) == {"reply", *fields.FIELD_NAMES}


def test_turn_schema_makes_every_field_nullable() -> None:
    properties = fields.turn_schema()["properties"]
    assert isinstance(properties, dict)

    for name in fields.FIELD_NAMES:
        assert properties[name]["type"] == ["string", "null"]


def test_turn_schema_constrains_entity_type_and_allows_null() -> None:
    properties = fields.turn_schema()["properties"]
    assert isinstance(properties, dict)

    assert properties["party_a_entity_type"]["enum"] == [*fields.ENTITY_TYPES, None]
