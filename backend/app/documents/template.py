"""Parser for the Common Paper templates in `templates/`.

Every template follows the same shape: fixed Standard Terms whose fill-in values
are marked with a span, e.g.

    the laws of the State of <span class="keyterms_link">Governing Law</span>

Parsing turns that into clauses carrying `Slot`s, so the prose stays verbatim and
the only thing the product ever substitutes is a value the user gave us. The
Standard Terms are never rewritten — that is the whole point of pairing them with
a generated Cover Page.

The parser is deliberately line-based rather than a full Markdown implementation:
these twelve files are machine-generated from one source and use a small, regular
subset (four indent levels, one inline emphasis form, one link form).
"""

import re
from dataclasses import dataclass
from pathlib import Path

#: Span classes that mark a fill-in value. Common Paper varies the class by which
#: companion document carries the value (cover page, order form, SOW); for our
#: purposes they are all "a value the user must supply".
FILL_CLASSES = frozenset(
    {"keyterms_link", "coverpage_link", "orderform_link", "sow_link", "businessterms_link"}
)

#: Span classes that mark structure rather than a value.
HEADING_CLASSES = frozenset({"header_2", "header_3"})

_INDENT_WIDTH = 4

_NUMBERED = re.compile(r"^(?P<indent> *)(?P<marker>[0-9]+|[a-z])\.[ \t]+(?P<text>.*)$")
_SPAN = re.compile(r'<span(?P<attrs>[^>]*)>(?P<text>.*?)</span>', re.DOTALL)
_CLASS = re.compile(r'class="(?P<name>[^"]+)"')
#: A bold lead-in only heads a clause when a full stop closes it. Without that
#: test, `**"Output"** means the data...` — a definition — would be split into a
#: heading and an orphaned predicate.
_LEADING_BOLD = re.compile(r"^\*\*(?P<heading>[^*]+)\*\*\.[ \t]*")
_LINK = re.compile(r"\[(?P<text>[^\]]*)\]\((?P<url>[^)]*)\)")
_BOLD = re.compile(r"\*\*(?P<text>[^*]+)\*\*")
#: Markdown autolinks (`<https://example.com>`) look like tags but carry content.
#: Unwrapped before `_TAG` runs, which would otherwise delete the URL entirely.
_AUTOLINK = re.compile(r"<(?P<url>[a-zA-Z][a-zA-Z0-9+.-]*://[^>\s]*)>")
#: Requires a real tag name terminator, so it cannot swallow an autolink.
_TAG = re.compile(r"</?[a-zA-Z][a-zA-Z0-9]*(?:\s[^>]*)?/?>")
_WHITESPACE = re.compile(r"\s+")

#: Trailing possessive, in both the straight and typographic apostrophe the
#: templates mix. `Provider's` and `Provider` are the same key term.
_POSSESSIVE = re.compile(r"[’']s$")


@dataclass(frozen=True)
class Slot:
    """A placeholder for a key term's value, e.g. `Governing Law`."""

    term: str


#: A run of literal prose, or a value to substitute into it.
Segment = str | Slot


@dataclass(frozen=True)
class Clause:
    """One numbered item of the Standard Terms."""

    #: Composed from the source's own numbering, e.g. `1`, `1.2`, `1.2.a`.
    number: str
    #: Nesting depth, 0 for a top-level section.
    level: int
    #: The bolded or `header_*` lead-in, empty when the clause is plain prose.
    heading: str
    body: list[Segment]


@dataclass(frozen=True)
class ParsedTemplate:
    """A template reduced to what the product needs to render and fill it."""

    title: str
    clauses: list[Clause]
    #: Distinct key terms in order of first appearance — the document's fields.
    terms: list[str]
    #: The CC BY 4.0 attribution line. Reproducing it is a licence condition, so
    #: it is carried through parsing rather than left behind with the source file.
    attribution: str


def normalise_term(raw: str) -> str:
    """Collapses the spelling variants the templates use for one key term.

    `Provider's`, `Provider’s`, and `Provider` all name the same value.
    """
    return _POSSESSIVE.sub("", raw.strip())


def parse_template(markdown: str) -> ParsedTemplate:
    """Parses one Common Paper template."""
    title = ""
    attribution = ""
    clauses: list[Clause] = []
    terms: list[str] = []
    seen: set[str] = set()

    # The source numbers every level from 1, so a clause's full number has to be
    # composed from the enclosing ones. This holds the current number per level.
    numbering: list[str] = []

    for line in markdown.splitlines():
        stripped = line.strip()
        if not stripped:
            continue

        if stripped.startswith("# ") and not title:
            title = _to_text(stripped[2:])
            continue

        # Attribution sits on its own trailing line, outside the numbering.
        if stripped.startswith("Common Paper"):
            attribution = _to_text(stripped)
            continue

        match = _NUMBERED.match(line)
        if not match:
            # Prose outside any numbered item — the MNDA's preamble, for example.
            # Attached as an unnumbered clause so nothing is silently dropped.
            heading, body = _to_segments(stripped)
            if body or heading:
                clauses.append(Clause(number="", level=0, heading=heading, body=body))
                _collect_terms(body, terms, seen)
            continue

        level = len(match.group("indent")) // _INDENT_WIDTH
        marker = match.group("marker")

        del numbering[level:]
        while len(numbering) < level:
            # A level that opens without a parent; keep the composed number honest
            # rather than indexing off the end.
            numbering.append("1")
        numbering.append(marker)

        heading, body = _to_segments(match.group("text"))
        clauses.append(
            Clause(number=".".join(numbering), level=level, heading=heading, body=body)
        )
        _collect_terms(body, terms, seen)

    canonical = _canonical_terms(terms)

    return ParsedTemplate(
        title=title,
        clauses=[_apply_canonical(clause, canonical) for clause in clauses],
        terms=[term for term in terms if canonical.get(term, term) == term],
        attribution=attribution,
    )


def _canonical_terms(terms: list[str]) -> dict[str, str]:
    """Maps each plural key term onto its singular when the template uses both.

    The templates refer to one value both ways — `Subscription Period` and
    `Subscription Periods` in the same agreement. Folding them is driven by what
    the file actually contains rather than by guessing at English plurals, so a
    term that only ever appears plural (`Increased Claims`) is left alone.
    """
    present = set(terms)
    return {term: term[:-1] for term in terms if term.endswith("s") and term[:-1] in present}


def _apply_canonical(clause: Clause, canonical: dict[str, str]) -> Clause:
    if not any(isinstance(s, Slot) and s.term in canonical for s in clause.body):
        return clause

    body: list[Segment] = [
        Slot(term=canonical[segment.term])
        if isinstance(segment, Slot) and segment.term in canonical
        else segment
        for segment in clause.body
    ]
    return Clause(number=clause.number, level=clause.level, heading=clause.heading, body=body)


def parse_template_file(path: Path) -> ParsedTemplate:
    return parse_template(path.read_text(encoding="utf-8"))


def _collect_terms(body: list[Segment], terms: list[str], seen: set[str]) -> None:
    for segment in body:
        if isinstance(segment, Slot) and segment.term not in seen:
            seen.add(segment.term)
            terms.append(segment.term)


def _to_segments(raw: str) -> tuple[str, list[Segment]]:
    """Splits one source line into its heading and its body segments."""
    # Anchors and other non-semantic spans are unwrapped first. They frequently
    # enclose a definition's bold term, which would otherwise hide it from the
    # heading tests below.
    rest = _SPAN.sub(_unwrap_incidental, raw)

    heading = ""
    leading = _SPAN.match(rest)
    if leading and _class_of(leading.group("attrs")) in HEADING_CLASSES:
        heading = _to_text(leading.group("text")).rstrip(".")
        rest = rest[leading.end() :]
    else:
        # Flat templates use `**Heading**.` instead of a span.
        bold = _LEADING_BOLD.match(rest)
        if bold:
            heading = _to_text(bold.group("heading"))
            rest = rest[bold.end() :]

    segments: list[Segment] = []
    cursor = 0

    for span in _SPAN.finditer(rest):
        if _class_of(span.group("attrs")) not in FILL_CLASSES:
            continue

        _append_text(segments, rest[cursor : span.start()])
        segments.append(Slot(term=normalise_term(_to_text(span.group("text")))))
        cursor = span.end()

    _append_text(segments, rest[cursor:])

    return heading, _trim_edges(segments)


def _trim_edges(segments: list[Segment]) -> list[Segment]:
    """Drops whitespace at the clause's outer edges.

    Space *between* segments is load-bearing — it sits either side of a slot — but
    the space a template leaves after a heading span is an artefact of the source
    formatting, and carrying it through would show up in every rendered clause.
    """
    trimmed = list(segments)

    for index, strip in ((0, str.lstrip), (-1, str.rstrip)):
        if trimmed and isinstance(trimmed[index], str):
            value = strip(trimmed[index])
            if value:
                trimmed[index] = value
            else:
                del trimmed[index]

    return trimmed


def _unwrap_incidental(match: re.Match[str]) -> str:
    """Replaces a span that is neither a value nor a heading with its own text."""
    name = _class_of(match.group("attrs"))
    if name in FILL_CLASSES or name in HEADING_CLASSES:
        return match.group(0)
    return match.group("text")


def _append_text(segments: list[Segment], raw: str) -> None:
    """Adds literal prose, merging with the run before it so slots stay adjacent.

    Whitespace at the edges is deliberately kept: it is the space either side of a
    slot, and stripping it would run a filled value into the words around it.
    """
    text = _to_text(raw, strip=False)
    if not text:
        return

    if segments and isinstance(segments[-1], str):
        segments[-1] = f"{segments[-1]}{text}"
    else:
        segments.append(text)


def _class_of(attrs: str) -> str:
    match = _CLASS.search(attrs)
    return match.group("name") if match else ""


def _to_text(raw: str, *, strip: bool = True) -> str:
    """Reduces inline Markdown and leftover HTML to the plain prose beneath it."""
    text = _LINK.sub(lambda match: match.group("text"), raw)
    text = _AUTOLINK.sub(lambda match: match.group("url"), text)
    text = _BOLD.sub(lambda match: match.group("text"), text)
    text = _TAG.sub("", text)
    # The templates double-space after a heading span; collapse so filled prose
    # reads evenly regardless of where a slot landed.
    text = _WHITESPACE.sub(" ", text)
    return text.strip() if strip else text


def fill(clause: Clause, values: dict[str, str]) -> str:
    """Renders a clause's body, substituting values and bracketing what is missing."""
    parts: list[str] = []

    for segment in clause.body:
        if isinstance(segment, str):
            parts.append(segment)
        else:
            parts.append(values.get(segment.term, "").strip() or f"[{segment.term}]")

    return _WHITESPACE.sub(" ", "".join(parts)).strip()
