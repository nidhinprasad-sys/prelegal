"""The catalogue and registry, checked against the real templates that ship with the product."""

from app.documents import catalogue, registry
from app.documents.registry import Document

from tests.conftest import CATALOG_PATH, TEMPLATES_DIR

#: Documents the product must be able to draft. If a template is dropped or
#: renamed, this is what notices.
EXPECTED_IDS = {
    "ai-addendum",
    "business-associate-agreement",
    "cloud-service-agreement",
    "data-processing-agreement",
    "design-partner-agreement",
    "mutual-nda",
    "partnership-agreement",
    "pilot-agreement",
    "professional-services-agreement",
    "service-level-agreement",
    "software-license-agreement",
}


def test_every_catalogued_template_is_loaded(documents: tuple[Document, ...]) -> None:
    assert {document.id for document in documents} == EXPECTED_IDS


def test_the_cover_page_is_not_offered_as_a_document(documents: tuple[Document, ...]) -> None:
    # It is a companion to the MNDA, and the product generates cover pages itself.
    assert not any("coverpage" in document.id for document in documents)


def test_every_document_has_fields_clauses_and_two_parties(
    documents: tuple[Document, ...],
) -> None:
    for document in documents:
        assert document.fields, f"{document.id} has no fields"
        assert document.clauses, f"{document.id} has no clauses"
        assert len(document.parties) == 2, f"{document.id} has parties {document.parties}"


def test_every_field_has_curated_guidance(documents: tuple[Document, ...]) -> None:
    """A term with no entry in the catalogue falls back to a bare restatement.

    That fallback keeps the product working, but it makes for a poor question, so
    no shipped document should be relying on it.
    """
    fallbacks = [
        (document.id, field.name)
        for document in documents
        for field in document.fields
        if field.description == f"The {field.name} for this agreement."
    ]

    assert fallbacks == []


def test_a_document_that_names_no_parties_gets_them_anyway(nda: Document) -> None:
    # The MNDA is symmetric: its Standard Terms say "each party" throughout and
    # never name one, so the parties exist only on the cover page.
    assert nda.parties == ("First Party", "Second Party")
    assert {field.name for field in nda.fields} >= {"First Party", "Second Party"}


def test_party_fields_are_appended_not_substituted_for_real_terms(
    documents: tuple[Document, ...],
) -> None:
    csa = registry.find(documents, "cloud-service-agreement")
    assert csa is not None
    # Provider and Customer are genuine key terms here, so no synthetic pair.
    assert set(csa.parties) == {"Provider", "Customer"}


def test_addenda_declare_what_they_supplement(documents: tuple[Document, ...]) -> None:
    supplementing = {d.id: d.spec.supplements for d in documents if d.spec.supplements}

    assert supplementing == catalogue.SUPPLEMENTS
    # Whatever they point at must itself be a real document.
    assert set(supplementing.values()) <= {document.id for document in documents}


def test_standalone_agreements_supplement_nothing(documents: tuple[Document, ...]) -> None:
    nda = registry.find(documents, "mutual-nda")
    assert nda is not None
    assert nda.spec.supplements == ""


def test_every_document_carries_a_licence_attribution(documents: tuple[Document, ...]) -> None:
    for document in documents:
        assert "CC BY 4.0" in document.spec.attribution
        assert "Common Paper" in document.spec.attribution


def test_required_fields_are_a_subset_of_fields(documents: tuple[Document, ...]) -> None:
    for document in documents:
        assert set(document.required_fields) <= set(document.fields)


def test_a_missing_template_is_skipped_rather_than_fatal(tmp_path) -> None:
    # Packaging fault, not user error: the rest of the product should still work.
    documents = registry.load_registry(tmp_path, CATALOG_PATH)

    assert documents == ()


def test_the_registry_is_cached_between_calls() -> None:
    first = registry.load_registry(TEMPLATES_DIR, CATALOG_PATH)
    second = registry.load_registry(TEMPLATES_DIR, CATALOG_PATH)

    assert first is second


def test_find_returns_none_for_an_unknown_id(documents: tuple[Document, ...]) -> None:
    assert registry.find(documents, "employment-contract") is None
