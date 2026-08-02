# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

Only the Mutual NDA is implemented so far. See Implementation Status at the end of this file for what exists today.

## Development process

When instructed to build a feature:
1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. Submit a PR using your github tools

## AI design

When writing code to make calls to LLMs, use your Cerebras skill to use LiteLLM via OpenRouter to the `openrouter/openai/gpt-oss-120b` model with Cerebras as the inference provider. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENROUTER_API_KEY in the .env file in the project root.

## Technical design

The entire project should be packaged into a Docker container.  
The backend should be in backend/ and be a uv project, using FastAPI.  
The frontend should be in frontend/  
The database should use SQLLite and be created from scratch each time the Docker container is brought up, allowing for a users table with sign up and sign in.  
Consider statically building the frontend and serving it via FastAPI, if that will work.  
There should be scripts in scripts/ for:  
```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```
Backend available at http://localhost:8000

## Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`

## Implementation Status

As of 2 August 2026, PL-5 merged to `main`.

### Built

**Foundation (PL-4)**
- Multi-stage `Dockerfile`: Node builds the frontend, `python:3.13-slim` + uv serves it. One container on http://localhost:8000.
- `backend/` — uv project (`package = false`), FastAPI. Entry point `uvicorn app.main:app`.
- SQLite is disposable: deleted and rebuilt from `app/database.py:SCHEMA` on every start, so there are no migrations. The `users` table exists (`id`, `email`, `password_hash`, `created_at`) but nothing reads or writes it yet.
- Frontend is a Next.js static export (`output: "export"`) served by FastAPI. Unmatched `/api/...` paths return JSON 404s rather than the frontend's HTML error page.
- Start/stop scripts for Mac, Linux, Windows; the Unix pair share `scripts/_docker.sh`. They pass the project `.env` into the container with `--env-file`, so `OPENROUTER_API_KEY` reaches the app without being baked into the image.
- Tests: `uv --directory backend run pytest` (backend), `npm --prefix frontend test` (Vitest, pure `src/lib` logic only).

**Mutual NDA creator (PL-3)**
- Manual form → live preview → client-side PDF via jsPDF. Logic in `frontend/src/lib/nda/`.

**AI drafting chat (PL-5)**
- `NdaCreator` is three panes over one `NdaFormData`: `ChatPanel` collects answers by conversation, `NdaForm` lets the user override any of them, `DocumentPreview` renders the result. `validate()` remains the only gate on the PDF download.
- One round trip per turn. `POST /api/chat` takes the whole transcript plus the answers so far and returns `{ reply, updates }` — the prose and the extracted fields are decided together in a single structured response, so they cannot contradict each other.
- **Stateless by design.** The frontend holds the conversation; the backend stores nothing. The database is wiped on every start and there is no real auth to scope a stored conversation to.
- `app/nda/fields.py` is the single source of truth on the backend: its `FIELDS` catalogue generates the strict JSON schema, the field descriptions in the prompt, and the filter that drops anything the model invents. `frontend/src/lib/nda/chat.ts` mirrors those flat names and owns the mapping onto `NdaFormData`.
- Wire format is flat snake_case (`party_a_name`) rather than nested — models fill it far more reliably, and "this turn learned nothing about party B" stays unambiguous.
- `app/llm.py` is the only module that imports litellm, and it imports it lazily (litellm costs seconds to import; nothing else should pay that). Every failure — transport, refusal, bad JSON — surfaces as `LlmError`.
- Without `OPENROUTER_API_KEY` the app still runs: `/api/chat` returns 503 and the form keeps working. Errors render as a message in the transcript, never a dead UI.

**Sign-in gate (PL-4)**
- `LoginScreen` accepts any email and password — **there is no authentication**. The session is an email in `localStorage`, read through `useSyncExternalStore` in `frontend/src/lib/session.ts`.
- Brand palette applied to the shell (login screen, header) only; the NDA form and document preview remain zinc.

### Not built yet
- Real authentication, document persistence, and the other 10 document types from catalog.json.
- Conversations do not survive a reload — the transcript lives in React state only.

### Current API endpoints
- `GET /api/health` — health check.
- `POST /api/chat` — one turn of the drafting conversation. `{ messages, answers }` in, `{ reply, updates }` out. 503 when unconfigured, 502 when the model fails.

### Conventions to follow
- Comments explain *why*, not what.
- Frontend: feature logic in `src/lib/<feature>/`, shared controls in `src/components/ui/`, `@/*` path alias.
- Backend: settings come from env vars via `app/config.py:get_settings()` (lru_cached — tests clear it).
- Tests stub the model at `app.nda.conversation.complete_json` via the `stub_llm` fixture — patched where it is used, not where it is defined. No test should import litellm or touch the network.
- Always use `connection()` from `app/database.py`. A bare `sqlite3.Connection` context manager commits but never closes, which locks the database file on Windows.
