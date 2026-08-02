# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

All 11 agreements in the catalogue are implemented. See Implementation Status at the end of this file for what exists today.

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

As of 2 August 2026, PL-6 merged to `main`.

### Built

**Foundation (PL-4)**
- Multi-stage `Dockerfile`: Node builds the frontend, `python:3.13-slim` + uv serves it. One container on http://localhost:8000.
- `backend/` — uv project (`package = false`), FastAPI. Entry point `uvicorn app.main:app`.
- SQLite is disposable: deleted and rebuilt from `app/database.py:SCHEMA` on every start, so there are no migrations. The `users` table exists (`id`, `email`, `password_hash`, `created_at`) but nothing reads or writes it yet.
- Frontend is a Next.js static export (`output: "export"`) served by FastAPI. Unmatched `/api/...` paths return JSON 404s rather than the frontend's HTML error page.
- Start/stop scripts for Mac, Linux, Windows; the Unix pair share `scripts/_docker.sh`. They pass the project `.env` into the container with `--env-file`, so `OPENROUTER_API_KEY` reaches the app without being baked into the image. `.env` is in both `.gitignore` and `.dockerignore` — it never enters the repo or the image.
- Tests: 82 backend (`uv --directory backend run pytest`), 46 frontend (`npm --prefix frontend test` — Vitest, pure `src/lib` logic only; components are covered by `tsc` and `next build`).
- `templates/` and `catalog.json` are **inputs to the app**, not documentation: they are read at startup and are copied into the image. `.dockerignore`'s `*.md` only matches the repo root, so `templates/*.md` survives.

**All document types (PL-6)**
- **Templates are the source of truth.** Every document is rendered from `templates/*.md` — the Common Paper Standard Terms, reproduced verbatim. The product never rewrites legal prose; it only fills the slots the template marks.
- Output is a generated **Cover Page** carrying the agreed values, followed by the **Standard Terms** unchanged. That is how these agreements are actually executed, and it keeps us out of the business of editing legal text.
- `app/documents/template.py` parses the Common Paper markdown. Fill-in values are marked by five span classes (`keyterms_link`, `coverpage_link`, `orderform_link`, `sow_link`, `businessterms_link`); `header_2`/`header_3` are structure. A document's field list is therefore **extracted from its own template**, so the two cannot drift.
- Parser subtleties worth knowing before touching it: text runs deliberately keep their **edge whitespace** (it is the space either side of a slot); markdown autolinks `<https://…>` are unwrapped before HTML tags are stripped, or the URL is deleted; a `**Bold**.` lead-in is a heading only when a full stop closes it, so `**"Output"** means …` stays a sentence; and a plural key term folds onto its singular only when the same template uses both.
- `app/documents/catalogue.py` holds what a template cannot tell us: a curated description per key term (~75 of them, shared across documents because a term means the same thing everywhere), which documents supplement which, and per-document overrides where a term shifts meaning. Names and prose descriptions come from `catalog.json`.
- **11 documents, not 12.** `catalog.json` lists twelve templates, but `mutual-nda-coverpage.md` is a companion to the MNDA rather than an agreement, and the product generates cover pages itself.
- The MNDA is the one template whose Standard Terms never name the parties — it is symmetric, so identities live only on the Cover Page. `EXTRA_PARTIES` supplies `First Party`/`Second Party` for it; every other document names its parties as real key terms.
- The assistant picks the document itself. Asked for something not in the catalogue it declines and offers the nearest fit — verified live against employment contracts and property leases. The supplements relationship is on the **catalogue line** in the prompt, not just the chosen-document section, because the model must know an addendum is one at the moment it recommends it.
- Switching document keeps the answers the new one still has fields for (`clean()` on the backend, `carryOver()` on the frontend), so changing your mind does not restart the interview.

**AI drafting chat (PL-5, generalised by PL-6)**
- Three panes over one document and one set of answers: `ChatPanel` collects, `DocumentForm` overrides, `DocumentPreview` renders. `isComplete()` is the only gate on the PDF download — the assistant never decides the document is finished.
- One round trip per turn. `POST /api/chat` takes the transcript, the chosen document, and the answers so far, and returns `{ reply, document_type, updates }`. The prose and the extracted values come from a single structured call, so they cannot contradict each other.
- The response schema is **built per turn** from the selected document's own fields, so the model can only answer with values that document has. On the turn that *chooses* a document the schema predates it, so no fields are collected until the next turn — this is deliberate, not a bug.
- **Stateless by design.** The frontend holds the conversation; the backend stores nothing. The database is wiped on every start and there is no real auth to scope a stored conversation to.
- A document's fields and clauses are fetched once and cached client-side; filling happens locally so the preview stays instant on every keystroke while template parsing lives in one place.
- `app/llm.py` is the only module that imports litellm, and it imports it lazily (litellm costs seconds to import; nothing else should pay that). Every failure — transport, refusal, bad JSON — surfaces as `LlmError`. Model and provider are overridable via `PRELEGAL_LLM_MODEL` / `PRELEGAL_LLM_PROVIDER`.
- Without `OPENROUTER_API_KEY` the app still runs: `/api/chat` returns 503 and the form keeps working. Errors render as a message in the transcript, never a dead UI.
- `ChatPanel` opens with a hardcoded greeting rather than an LLM call — the first question never depends on anything the model knows.
- A turn reports `updates`, not whole state, and `DocumentCreator` merges with a functional `setState`. A turn spans an `await`; merging a captured snapshot would clobber a field edited by hand while the reply was in flight.
- The `.claude/skills/cerebras/SKILL.MD` referenced under "AI design" is **empty**; the LiteLLM/OpenRouter/Cerebras wiring lives in `app/llm.py` and `app/config.py`.

**Sign-in gate (PL-4)**
- `LoginScreen` accepts any email and password — **there is no authentication**. The session is an email in `localStorage`, read through `useSyncExternalStore` in `frontend/src/lib/session.ts`.
- Brand palette is applied to `LoginScreen`, `DocumentCreator`, `ChatPanel`, and `DocumentPicker`. `DocumentForm`, `DocumentPreview`, and `components/ui/Field.tsx` remain zinc.

### Not built yet
- Real authentication and document persistence.
- Conversations do not survive a reload — the transcript lives in React state only.
- No streaming, no turn cancellation, and no rate limiting on `/api/chat`.
- Order Forms and Statements of Work. Several Standard Terms reference them; their values are collected as ordinary cover-page fields rather than as separate documents.

### Known rough edges
- `scripts/start-windows.ps1` fails on the `docker build` step under Windows PowerShell 5.1: `$ErrorActionPreference = "Stop"` turns docker's stderr build progress into a terminating error. Pre-existing, not specific to any one feature. Build and run with `docker` directly, or use the Bash scripts, until it is fixed.
- A key term with no entry in `FIELD_SPECS` still works but produces a weak question ("The X for this agreement."). `test_every_field_has_curated_guidance` fails if a shipped document relies on that fallback.

### Current API endpoints
- `GET /api/health` — health check.
- `GET /api/documents` — the catalogue: id, name, description, and what each addendum supplements.
- `GET /api/documents/{id}` — one document's fields, parties, clauses-with-slots, and licence attribution. 404 for an unknown id.
- `POST /api/chat` — one turn. `{ messages, document_type, answers }` in, `{ reply, document_type, updates }` out. 503 when unconfigured, 502 when the model fails, 422 past the 100-message / 4000-character limits in `app/routers/chat.py`.

### Conventions to follow
- Comments explain *why*, not what.
- Frontend: feature logic in `src/lib/<feature>/`, shared controls in `src/components/ui/`, `@/*` path alias.
- Backend: settings come from env vars via `app/config.py:get_settings()` (lru_cached — tests clear it).
- Tests stub the model at `app.documents.conversation.complete_json` via the `stub_llm` fixture — patched where it is used, not where it is defined. No test should import litellm or touch the network.
- Backend tests run against the **real** templates, not fixtures: they are fixed inputs that ship with the product, and parsing a hand-written stand-in would only prove the parser handles the stand-in.
- Always use `connection()` from `app/database.py`. A bare `sqlite3.Connection` context manager commits but never closes, which locks the database file on Windows.
