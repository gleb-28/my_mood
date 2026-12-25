# my_mood backend

self-hosted Go API using Gin, GORM and pure-Go SQLite
([`github.com/glebarez/sqlite`](https://github.com/glebarez/sqlite), no CGO).
it provides `/api/health`, a token-protected `/api/auth/verify` endpoint for the
frontend login gate (using `AUTH_TOKEN`), and a separately token-protected
`/api/sync` API for last-write-wins record sync (using `API_KEY`). the Angular
frontend is served by Nginx, which reverse-proxies `/api/` requests here; the
client remains local-first in IndexedDB, caches the verified login token on the
device for offline use, and only calls the sync API with the configured sync
`API_KEY` when sync is enabled.

## requirements

- Go 1.27.5+ (matches the `go` directive in [`go.mod`](go.mod))
- no C compiler or CGO toolchain needed; SQLite is pure Go and requires no
  separate database server
- optional: `make` for the [`Makefile`](Makefile) shortcuts
- optional: `curl` for health-check commands
- optional: Docker for building/running the container image
- network access on the first `go mod download` to fetch Go modules
  (`go.mod` and `go.sum` are checked in)

## layout

```text
backend/
  cmd/api/              # application entry point + graceful shutdown
  internal/config/      # env/.env configuration
  internal/database/    # SQLite/GORM setup, pragmas and migrations
  internal/handlers/    # HTTP handlers (health, auth, sync)
  internal/middleware/  # Bearer token auth middleware
  internal/models/      # sync payload and record structs
  internal/repository/  # LWW sync persistence and queries
  internal/router/      # Gin route registration
```

## fresh module setup

`go.mod` and `go.sum` are checked in. if starting from scratch:

```bash
cd backend
go mod init github.com/gleb-28/my_mood/backend
go get github.com/gin-gonic/gin gorm.io/gorm github.com/glebarez/sqlite github.com/joho/godotenv
go mod tidy
```

## configure

the repository root [`.env`](../.env.example) is the single environment file
shared by local backend development, Docker Compose, and deployment. create it
from the repository root and generate two strong, different tokens:

```bash
cp .env.example .env
openssl rand -hex 16   # paste into .env as AUTH_TOKEN=... (app login)
openssl rand -hex 16   # paste into .env as API_KEY=... (sync; must differ)
```

`config.Load()` searches upward from the backend working directory for the
nearest `.env`, so running `go run ./cmd/api` from `backend/` loads the root
`.env` automatically. existing environment variables take precedence.

environment variables:

| variable       | default             | purpose                               |
| -------------- | ------------------- | ------------------------------------- |
| `BACKEND_PORT` | `8080`              | HTTP listen port (1–65535)            |
| `DB_PATH`      | `./data/my_mood.db` | SQLite file; parent dir auto-created  |
| `GIN_MODE`     | `debug`             | `debug`, `release`, or `test`         |
| `AUTH_TOKEN`   | — (required)        | Bearer token for app login (`/api/auth/verify`); must differ from `API_KEY` |
| `API_KEY`      | — (required)        | Bearer token for `/api/sync`; must differ from `AUTH_TOKEN` |

## run

```bash
go run ./cmd/api
# or
make run
```

the API listens on `:8080`. SQLite runs with WAL mode, `busy_timeout=5000`
and `foreign_keys=ON`, and a single pooled connection to avoid writer
contention.

```bash
curl http://localhost:8080/api/health
# {"status":"ok"}
```

## auth & sync api

`GET /api/health` is open and unauthenticated. the login verification endpoint
requires `Authorization: Bearer <AUTH_TOKEN>`, while both sync endpoints require
`Authorization: Bearer <API_KEY>` (constant-time compare; missing or wrong tokens
return `401` with `WWW-Authenticate: Bearer`):

- `GET /api/auth/verify` returns `200 {"status":"ok"}` for the valid
  `AUTH_TOKEN`. the frontend login screen calls it before caching the login token
  locally for offline use.

- `POST /api/sync` accepts a grouped JSON payload with arrays `moods`,
  `scaleMetrics`, `checkIns`, `tags`, `tagGroups`, `appSettings` and optional
  `clearedAt` (global clear-all timestamp). the body is capped at 10 MiB and must
  be one strict JSON document. every record must include `id` (non-empty) and
  `updatedAt` (positive Unix milliseconds); optional `isDeleted: true` marks a
  soft-deleted tombstone. validation errors return `400 {"error":"..."}`. records
  are upserted atomically in one SQLite transaction using last-write-wins: the write
  is ignored when `updatedAt` is older than the stored record (`>=` overwrites).
  `isDeleted: true` stores a tombstone instead of physically removing the row.
  `clearedAt` advances the global clear marker (max with stored) and active writes
  at or before it are ignored. returns `200 {"status":"ok"}`.
- `GET /api/sync?since=<timestamp>` returns all records with
  `updatedAt > max(since, cleared_at)` grouped in the same payload shape plus the
  nonzero `clearedAt` marker, ordered by `updatedAt` ascending within each group.
  `since` defaults to `0` when omitted; invalid or negative values return
  `400 {"error":"invalid since parameter"}`. tombstones are included so clients can
  delete local copies.

to connect the Angular client, start the full stack (or the dev backend + frontend
proxy), sign in on the login screen with `AUTH_TOKEN`, open **Settings → Sync**,
paste `API_KEY` into **Sync API key**, keep **Server URL** at `/api`, and enable
the toggle. sync sends the separate `API_KEY`, not the login token; the login
token, sync config (`enabled`, `apiKey`, `apiBaseUrl`), and sync progress are
stored per device in the browser's `localStorage`, never on the server; see the
root [`README.md`](../README.md#enable-sync-optional) for the full setup flow and
[`../docs/DATA.md`](../docs/DATA.md#frontend-sync-client) for the client cycle.

server storage is one table per entity (`moods`, `scale_metrics`, `check_ins`,
`tags`, `tag_groups`, `app_settings`). each table has `id TEXT PRIMARY KEY`,
`updated_at INTEGER NOT NULL`, `is_deleted INTEGER NOT NULL DEFAULT 0`, a
`data TEXT NOT NULL` JSON column, and an `idx_<table>_updated_at` index. a
singleton `sync_meta` table stores the global `cleared_at` clear marker.
migrations create tables/indexes idempotently. see
[`../docs/DATA.md`](../docs/DATA.md) for the full record and payload schema.

```bash
AUTH_TOKEN=change-me-auth
API_KEY=change-me-sync
BASE=http://localhost:8080

curl -H "Authorization: Bearer $AUTH_TOKEN" "$BASE/api/auth/verify"
# {"status":"ok"}

curl -X POST "$BASE/api/sync" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "moods": [{
      "id": "mood-1",
      "updatedAt": 1700000000000,
      "isDeleted": false,
      "timestamp": 1699920000000,
      "loggedAt": 1700000000000,
      "score": 4,
      "note": "good day",
      "scaleMetrics": [{"scaleMetricId": "preset-energy", "value": 8}],
      "checkIns": [],
      "tags": []
    }]
  }'
# {"status":"ok"}

curl -H "Authorization: Bearer $API_KEY" "$BASE/api/sync?since=0"
```

## docker

from the repository root:

```bash
docker build -t my_mood-backend ./backend
docker run --rm -p 8080:8080 \
  -e AUTH_TOKEN=change-me-auth \
  -e API_KEY=change-me-sync \
  -v "$(pwd)/backend/data:/app/data" my_mood-backend
curl http://localhost:8080/api/health
```

the multi-stage [`Dockerfile`](Dockerfile) builds a static binary without CGO
(`CGO_ENABLED=0`, `-trimpath -ldflags="-s -w"`) on `golang:1.27-alpine` and runs
it on `alpine:3.22` with `ca-certificates`, `tzdata` and `/app/data` available
for the SQLite database. in compose, the backend healthcheck hits
`/api/health`; the frontend service depends on it being healthy. for the full
stack with Nginx, the frontend-only compose file and VPS deployment, see
[`../deploy/README.md`](../deploy/README.md).

## checks

```bash
go test ./...
go vet ./...
make build
```

`SIGINT`/`SIGTERM` triggers a graceful HTTP shutdown with a 10-second timeout
and closes the database cleanly.

## docs

- [repository README](../README.md) — project overview and structure
- [frontend README](../frontend/README.md) — angular development and Nginx setup
- [deploy README](../deploy/README.md) — docker Compose and VPS deployment
- [architecture](../docs/ARCHITECTURE.md) · [data model](../docs/DATA.md)
