"""The parsed, catalogued documents the product can produce.

Templates are parsed once and cached: they ship with the image and never change
at runtime, so re-reading them per request would buy nothing. A document's field
list comes from its own template rather than a hand-kept list, which is what stops
the two drifting apart.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from app.documents import catalogue
from app.documents.catalogue import DocumentSpec
from app.documents.template import Clause, ParsedTemplate, parse_template_file

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Field:
    """One thing the user must tell us, ready to put in front of a model or a form."""

    #: The key term as the template spells it, e.g. `Governing Law`. Also the key
    #: answers are stored under.
    name: str
    description: str
    required: bool


@dataclass(frozen=True)
class Document:
    """A document type: what it is, what it needs, and the prose it renders into."""

    spec: DocumentSpec
    fields: tuple[Field, ...]
    clauses: tuple[Clause, ...]
    title: str
    #: Field names of the signing parties, in cover-page order.
    parties: tuple[str, ...]

    @property
    def id(self) -> str:
        return self.spec.id

    @property
    def required_fields(self) -> tuple[Field, ...]:
        return tuple(field for field in self.fields if field.required)


def _parties_of(spec: DocumentSpec, terms: list[str]) -> tuple[str, ...]:
    """Names the signing parties, falling back for templates that never name them."""
    named = tuple(term for term in terms if term in catalogue.PARTY_TERMS)
    return named or catalogue.EXTRA_PARTIES.get(spec.id, ())


def _build(spec: DocumentSpec, parsed: ParsedTemplate) -> Document:
    parties = _parties_of(spec, parsed.terms)

    # A party the prose never mentions still has to sign, so it becomes a field
    # even though no slot refers to it.
    names = [*parsed.terms, *(party for party in parties if party not in parsed.terms)]

    fields = tuple(
        Field(
            name=name,
            description=catalogue.spec_for(spec.id, name).description,
            required=catalogue.spec_for(spec.id, name).required,
        )
        for name in names
    )

    return Document(
        spec=spec,
        fields=fields,
        clauses=tuple(parsed.clauses),
        # The MNDA's own template is titled "Standard Terms"; the catalogue name
        # is what a user would recognise.
        title=spec.name,
        parties=parties,
    )


@lru_cache
def load_registry(templates_dir: Path, catalog_path: Path) -> tuple[Document, ...]:
    """Parses every catalogued template. Cached — the files are immutable at runtime."""
    documents: list[Document] = []

    for spec in catalogue.load_documents(catalog_path):
        path = templates_dir / spec.filename
        if not path.is_file():
            # A catalogue entry with no template is a packaging fault, not a user
            # error; skip it so the rest of the product still works.
            logger.error("No template at %s for document %r — skipping.", path, spec.id)
            continue

        documents.append(_build(spec, parse_template_file(path)))

    if not documents:
        logger.error("No document templates found in %s.", templates_dir)

    return tuple(documents)


def find(documents: tuple[Document, ...], document_id: str) -> Document | None:
    return next((document for document in documents if document.id == document_id), None)
