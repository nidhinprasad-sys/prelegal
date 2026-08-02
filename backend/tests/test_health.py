"""The /api surface: the health check, and what happens off it."""

from fastapi.testclient import TestClient


def test_health_reports_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_unknown_api_path_returns_json_not_the_frontend(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")
    assert "does-not-exist" in response.json()["detail"]


def test_unknown_api_path_is_json_for_writes_too(client: TestClient) -> None:
    response = client.post("/api/does-not-exist", json={})

    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")
