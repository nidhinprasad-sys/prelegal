"""The document catalogue and each document's shape.

A document's clauses are served once and filled in the browser rather than
rendered per request. The preview updates on every keystroke, and a round trip
per character would be both slow and pointless — the prose is fixed, only the
values move.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.config import Settings, get_settings
from app.documents import registry
from app.documents.registry import Document
from app.documents.template import Slot

router = APIRouter(tags=["documents"])


class DocumentSummary(BaseModel):
    """A catalogue entry: enough to choose a document, not to fill one in."""

    id: str
    name: str
    description: str
    #: Empty for standalone agreements; otherwise the document this supplements.
    supplements: str


class FieldModel(BaseModel):
    name: str
    description: str
    required: bool


class SegmentModel(BaseModel):
    """Either literal prose or a slot to substitute a value into."""

    kind: Literal["text", "slot"]
    value: str


class ClauseModel(BaseModel):
    number: str
    level: int
    heading: str
    body: list[SegmentModel]


class DocumentDetail(BaseModel):
    """Everything needed to render and fill one document."""

    id: str
    name: str
    description: str
    supplements: str
    #: Reproduced in the rendered document to satisfy CC BY 4.0.
    attribution: str
    fields: list[FieldModel]
    #: Field names of the signing parties, in cover-page order.
    parties: list[str]
    clauses: list[ClauseModel]


def get_documents(
    settings: Annotated[Settings, Depends(get_settings)],
) -> tuple[Document, ...]:
    return registry.load_registry(settings.templates_dir, settings.catalog_path)


Documents = Annotated[tuple[Document, ...], Depends(get_documents)]


@router.get("/documents")
def list_documents(documents: Documents) -> list[DocumentSummary]:
    return [
        DocumentSummary(
            id=document.id,
            name=document.spec.name,
            description=document.spec.description,
            supplements=document.spec.supplements,
        )
        for document in documents
    ]


@router.get("/documents/{document_id}")
def read_document(document_id: str, documents: Documents) -> DocumentDetail:
    document = registry.find(documents, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail=f"Unknown document type: {document_id}")

    return DocumentDetail(
        id=document.id,
        name=document.spec.name,
        description=document.spec.description,
        supplements=document.spec.supplements,
        attribution=document.spec.attribution,
        fields=[
            FieldModel(name=f.name, description=f.description, required=f.required)
            for f in document.fields
        ],
        parties=list(document.parties),
        clauses=[
            ClauseModel(
                number=clause.number,
                level=clause.level,
                heading=clause.heading,
                body=[
                    SegmentModel(kind="slot", value=segment.term)
                    if isinstance(segment, Slot)
                    else SegmentModel(kind="text", value=segment)
                    for segment in clause.body
                ],
            )
            for clause in document.clauses
        ],
    )
