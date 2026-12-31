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
  internal/logging/     # unified info/debug log formatting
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

the [`.env.example`](../.env.example) is the single environment template
shared by local backend development, standalone Compose installs, and deployment.
for local development in a clone, create `.env` at the repository root; for a
standalone Compose install, put it next to the downloaded `docker-compose.yaml`.
generate two strong, different tokens:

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
| `LOG_LEVEL`    | `info`              | `info` or `debug`                     |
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
return `401` with `WWW-Authenticate: Bearer`). every API response is sent with
`Cache-Control: no-store` and `X-Content-Type-Options: nosniff`:

- `GET /api/auth/verify` returns `200 {"status":"ok"}` for the valid
  `AUTH_TOKEN`. the frontend login screen calls it before caching the login token
  locally for offline use.

- `POST /api/sync` accepts a grouped JSON payload with arrays `moods`,
  `scaleMetrics`, `checkIns`, `tags`, `tagGroups`, `appSettings` and optional
  `clearedAt` (global clear-all timestamp) and `knownClearedAt` (highest clear marker
  the pushing client has applied). the body is capped at 10 MiB and must be one JSON
  object with no trailing documents (`null`, arrays, malformed JSON and extra documents
  return `400`; bodies over 10 MiB return `413 {"error":"request body too large"}`).
  every record must include `id` (non-empty) and `updatedAt` (positive
  Unix milliseconds); ids must be unique within each table, and optional
  `isDeleted: true` marks a soft-deleted tombstone.
  validation errors return `400 {"error":"..."}`. the request is applied atomically in
  one SQLite transaction: an advancing `clearedAt` physically deletes every row in all
  entity tables; a client whose `knownClearedAt` is older than the stored clear marker
  (and is not issuing a newer clear) gets `200 {"status":"ok","stale":true}` and no
  rows are written; otherwise records newer than the clear marker are upserted with
  server-assigned `rev` revisions using last-write-wins (delete wins equal-timestamp
  ties, equal active writes with changed data overwrite, stale older writes are
  ignored, and an identical replay is a no-op that does not consume a new `rev`).
  `isDeleted: true` stores a tombstone instead of physically removing the row. returns
  `200 {"status":"ok"}`.
- `GET /api/sync?since=<revision>` returns all records with
  `rev > since` and `updated_at > cleared_at` grouped in the same payload shape plus
  the current `cursor` (`seq`), `clearedAt` marker and stable database `epoch`,
  ordered by `rev` ascending within each group. `since` defaults to `0` when omitted;
  invalid or negative values return `400 {"error":"invalid since parameter"}`.
  tombstones are included so clients can delete local copies. using server revisions
  instead of client timestamps means clock skew cannot hide incremental changes; an
  omitted `since` returns a full snapshot.

to connect the Angular client, start the full stack (or the dev backend + frontend
proxy), sign in on the login screen with `AUTH_TOKEN`, open **Settings → Sync**,
paste `API_KEY` into **Sync API key**, keep **Server URL** at `/api`, and enable
the toggle. sync sends the separate `API_KEY`, not the login token; the login
token, sync config (`enabled`, `apiKey`, `apiBaseUrl`), and sync progress
(revision cursor + server epoch) are stored per device in the browser's `localStorage`,
while clear markers live in the device-local IndexedDB `syncState` store, never on the
server as device state; see the
root [`README.md`](../README.md#enable-sync-optional) for the full setup flow and
[`../docs/DATA.md`](../docs/DATA.md#frontend-sync-client) for the client cycle.

server storage is one table per entity (`moods`, `scale_metrics`, `check_ins`,
`tags`, `tag_groups`, `app_settings`). each table has `id TEXT PRIMARY KEY`,
`updated_at INTEGER NOT NULL`, `is_deleted INTEGER NOT NULL DEFAULT 0`, a
`data TEXT NOT NULL` JSON column and a server-assigned `rev INTEGER` change revision,
with indexes on `updated_at` and `rev`. a singleton `sync_meta` table stores the global
`cleared_at` clear marker, `seq` (latest revision / pull cursor) and `epoch` (stable
database id for reset detection). migrations idempotently create the current tables,
indexes and singleton metadata row. see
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

the multi-stage [`Dockerfile`](Dockerfile) cross-compiles a static binary without CGO
(`CGO_ENABLED=0`, `-trimpath -ldflags="-s -w"`) on `golang:1.27-alpine` and runs
it on `alpine:3.22` with `ca-certificates`, `tzdata` and `/app/data` available
for the SQLite database. release tags publish multi-arch (`linux/amd64`,
`linux/arm64`) images to `ghcr.io/gleb-28/my_mood-backend` via
[`.github/workflows/release.yml`](../.github/workflows/release.yml); the root
Compose files pull those published images rather than building locally. in
compose, the backend healthcheck hits `/api/health`; the frontend service depends
on it being healthy. for the full stack with Nginx, the frontend-only compose
file and VPS deployment, see [`../deploy/README.md`](../deploy/README.md).

## checks

```bash
go test ./...
go vet ./...
make build
# or all formatting/vet/test checks at once:
make check
```

`SIGINT`/`SIGTERM` triggers a graceful HTTP shutdown with a 10-second timeout
and closes the database cleanly.

## docs

- [repository README](../README.md) — project overview and structure
- [frontend README](../frontend/README.md) — angular development and Nginx setup
- [deploy README](../deploy/README.md) — docker Compose and VPS deployment
- [architecture](../docs/ARCHITECTURE.md) · [data model](../docs/DATA.md)
