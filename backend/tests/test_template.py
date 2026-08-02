"""The Common Paper template parser."""

from app.documents.template import Slot, fill, normalise_term, parse_template

SPAN = '<span class="keyterms_link">Governing Law</span>'


def parse_one(line: str):
    """Parses a single numbered clause and returns it."""
    return parse_template(f"# Title\n\n1. {line}\n").clauses[0]


def test_title_is_taken_from_the_heading() -> None:
    assert parse_template("# Standard Terms\n").title == "Standard Terms"


def test_a_fill_span_becomes_a_slot() -> None:
    clause = parse_one(f"Governed by the laws of {SPAN}.")

    assert clause.body == ["Governed by the laws of ", Slot("Governing Law"), "."]


def test_slots_keep_the_spaces_around_them() -> None:
    # Trimming each run would run a filled value into the words either side.
    assert fill(parse_one(f"before {SPAN} after"), {"Governing Law": "Delaware"}) == (
        "before Delaware after"
    )


def test_an_unfilled_slot_renders_as_a_bracketed_marker() -> None:
    assert fill(parse_one(f"the laws of {SPAN}"), {}) == "the laws of [Governing Law]"


def test_a_blank_answer_is_treated_as_unfilled() -> None:
    assert fill(parse_one(SPAN), {"Governing Law": "   "}) == "[Governing Law]"


def test_a_possessive_names_the_same_term() -> None:
    clause = parse_one('<span class="keyterms_link">Provider’s</span> obligations')

    assert clause.body[0] == Slot("Provider")


def test_normalise_term_strips_both_apostrophes() -> None:
    assert normalise_term("Provider’s") == "Provider"
    assert normalise_term("Provider's") == "Provider"


def test_a_plural_folds_onto_its_singular_when_both_appear() -> None:
    markdown = (
        "# T\n\n"
        '1. During the <span class="orderform_link">Subscription Period</span>.\n'
        '2. All <span class="orderform_link">Subscription Periods</span> renew.\n'
    )
    parsed = parse_template(markdown)

    assert parsed.terms == ["Subscription Period"]
    assert parsed.clauses[1].body[1] == Slot("Subscription Period")


def test_a_plural_with_no_singular_is_left_alone() -> None:
    parsed = parse_template('# T\n\n1. <span class="keyterms_link">Increased Claims</span> apply.\n')

    assert parsed.terms == ["Increased Claims"]


def test_a_heading_span_becomes_the_clause_heading() -> None:
    clause = parse_one('<span class="header_3">Product Access.</span>  Partner may access it.')

    assert clause.heading == "Product Access"
    assert clause.body == ["Partner may access it."]


def test_a_bold_lead_in_becomes_the_clause_heading() -> None:
    clause = parse_one("**Introduction**. This Agreement allows each party to disclose.")

    assert clause.heading == "Introduction"
    assert clause.body == ["This Agreement allows each party to disclose."]


def test_a_bold_definition_is_not_split_into_a_heading() -> None:
    # `**"Output"** means ...` is a sentence, not a heading followed by a body.
    clause = parse_one('**"Output"** means the data created by the AI Services.')

    assert clause.heading == ""
    assert fill(clause, {}) == '"Output" means the data created by the AI Services.'


def test_nested_numbering_is_composed_from_the_source() -> None:
    markdown = "# T\n\n1. Overview\n    1. First point\n    2. Second point\n        a. Detail\n2. Fees\n"
    numbers = [(c.number, c.level) for c in parse_template(markdown).clauses]

    assert numbers == [("1", 0), ("1.1", 1), ("1.2", 1), ("1.2.a", 2), ("2", 0)]


def test_markdown_links_keep_their_text() -> None:
    assert fill(parse_one("free under [CC BY 4.0](https://example.com/licence)"), {}) == (
        "free under CC BY 4.0"
    )


def test_an_autolink_keeps_its_url() -> None:
    # `<https://...>` looks like a tag; deleting it would lose the URL from a
    # definition that exists to point at it.
    clause = parse_one("posted at <https://commonpaper.com/standards/sla/2.0/>.")

    assert fill(clause, {}) == "posted at https://commonpaper.com/standards/sla/2.0/."


def test_anchor_spans_are_unwrapped_not_dropped() -> None:
    clause = parse_one('<span id="4.5">**"SLA"**</span> means these terms.')

    assert fill(clause, {}) == '"SLA" means these terms.'


def test_attribution_is_captured_when_the_template_carries_one() -> None:
    markdown = "# T\n\n1. A clause.\n\nCommon Paper Mutual NDA free to use under CC BY 4.0.\n"
    parsed = parse_template(markdown)

    assert "CC BY 4.0" in parsed.attribution
    # It must not be swept up as a clause.
    assert len(parsed.clauses) == 1


def test_terms_are_listed_once_in_order_of_first_appearance() -> None:
    markdown = (
        "# T\n\n"
        f"1. {SPAN} and <span class=\"keyterms_link\">Chosen Courts</span>.\n"
        f"2. Again {SPAN}.\n"
    )

    assert parse_template(markdown).terms == ["Governing Law", "Chosen Courts"]
