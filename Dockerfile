# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1 — build the frontend into static files
# ---------------------------------------------------------------------------
FROM node:24-alpine AS frontend

WORKDIR /build

# Dependencies first: this layer is reused whenever only source files change.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
# `output: "export"` in next.config.ts makes this write a static site to ./out
RUN npm run build

# ---------------------------------------------------------------------------
# Stage 2 — the FastAPI app, which serves both the API and those files
# ---------------------------------------------------------------------------
FROM python:3.13-slim AS runtime

COPY --from=ghcr.io/astral-sh/uv:0.12.1 /uv /usr/local/bin/uv

WORKDIR /app

ENV PRELEGAL_STATIC_DIR=/app/static \
    PRELEGAL_DB_PATH=/app/data/prelegal.db \
    PRELEGAL_TEMPLATES_DIR=/app/templates \
    PRELEGAL_CATALOG_PATH=/app/catalog.json \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev

COPY backend/app ./app
# The agreement templates and the catalogue describing them are read at startup,
# so they are inputs to the app rather than documentation.
COPY templates ./templates
COPY catalog.json ./catalog.json
COPY --from=frontend /build/out ./static

EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
    CMD ["uv", "run", "--no-sync", "python", "-c", \
         "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"]

# --no-sync: the environment is already built into the image.
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
