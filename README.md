# prelegal

Platform for drafting common legal agreements.

## Status: In progress 🚧

This project is actively under development and is **not yet ready for use**.
Work is expected to be completed by **5 August 2026**.

Expect the following until then:

- Incomplete or missing functionality
- Breaking changes without notice
- Documentation that lags behind the code

Full documentation — setup, usage, and contribution guidelines — will land as part
of completion.

> **No accounts yet.** The sign-in screen accepts any email and password and
> takes you straight into the platform. Real authentication is still to come.

## Running it

Docker is the only prerequisite. The scripts build the image and start the app
on <http://localhost:8000>.

```bash
# macOS
scripts/start-mac.sh
scripts/stop-mac.sh

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh
```

```powershell
# Windows
scripts\start-windows.ps1
scripts\stop-windows.ps1
```

Set `PORT` to publish somewhere other than 8000.

## Layout

| Path        | What it is                                                        |
| ----------- | ----------------------------------------------------------------- |
| `frontend/` | Next.js app, exported to static files at build time                |
| `backend/`  | FastAPI app: the `/api` endpoints, and it serves those files       |
| `templates/`| Source agreement templates (see [catalog.json](catalog.json))      |
| `scripts/`  | Start and stop the container                                       |

The SQLite database is temporary: it is deleted and recreated from schema on
every start, so anything saved is gone when the container restarts.

## Working on the backend

```bash
uv --directory backend run pytest        # tests
uv --directory backend run uvicorn app.main:app --reload
```

Run `npm run build` in `frontend/` first if you want the backend to serve the
UI as well as the API; without it, the API runs on its own.

## License

See [LICENSE](LICENSE).
