"""Liveness endpoint, used by the start scripts to know when the app is up."""

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str


@router.get("/health")
def read_health() -> HealthResponse:
    return HealthResponse(status="ok")
