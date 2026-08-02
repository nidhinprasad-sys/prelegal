"""The /api/documents endpoints."""

from fastapi.testclient import TestClient


def test_the_catalogue_lists_every_document(client: TestClient) -> None:
    response = client.get("/api/documents")

    assert response.status_code == 200
    body = response.json()
    assert len(body) == 11
    assert {"mutual-nda", "cloud-service-agreement"} <= {entry["id"] for entry in body}


def test_the_catalogue_names_what_an_addendum_supplements(client: TestClient) -> None:
    body = {entry["id"]: entry for entry in client.get("/api/documents").json()}

    assert body["service-level-agreement"]["supplements"] == "cloud-service-agreement"
    assert body["mutual-nda"]["supplements"] == ""


def test_a_document_carries_its_fields_parties_and_clauses(client: TestClient) -> None:
    body = client.get("/api/documents/mutual-nda").json()

    assert body["name"] == "Mutual Non-Disclosure Agreement (Standard Terms)"
    assert body["parties"] == ["First Party", "Second Party"]
    assert {field["name"] for field in body["fields"]} >= {"Governing Law", "Purpose"}
    assert body["clauses"]


def test_a_document_carries_its_licence_attribution(client: TestClient) -> None:
    assert "CC BY 4.0" in client.get("/api/documents/mutual-nda").json()["attribution"]


def test_clauses_carry_slots_the_frontend_can_fill(client: TestClient) -> None:
    body = client.get("/api/documents/mutual-nda").json()

    slots = {
        segment["value"]
        for clause in body["clauses"]
        for segment in clause["body"]
        if segment["kind"] == "slot"
    }
    field_names = {field["name"] for field in body["fields"]}

    assert slots, "no slots were sent, so nothing could be filled in"
    # Every slot must name a field, or the frontend has nothing to put in it.
    assert slots <= field_names


def test_clause_numbering_and_nesting_survive_the_wire(client: TestClient) -> None:
    clauses = client.get("/api/documents/design-partner-agreement").json()["clauses"]
    numbers = {clause["number"]: clause["level"] for clause in clauses}

    assert numbers["1"] == 0
    assert numbers["1.1"] == 1


def test_every_document_can_be_fetched(client: TestClient) -> None:
    for entry in client.get("/api/documents").json():
        response = client.get(f"/api/documents/{entry['id']}")

        assert response.status_code == 200, entry["id"]
        assert response.json()["fields"], entry["id"]


def test_an_unknown_document_is_a_404(client: TestClient) -> None:
    response = client.get("/api/documents/employment-contract")

    assert response.status_code == 404
    assert "employment-contract" in response.json()["detail"]
