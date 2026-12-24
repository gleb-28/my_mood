# my_mood backend

Self-hosted Go API using Gin, GORM and pure-Go SQLite
([`github.com/glebarez/sqlite`](https://github.com/glebarez/sqlite), no CGO).
The Angular frontend is served by Nginx, which proxies `/api/` requests here.

## Requirements

- Go 1.27.5+ (matches the `go` directive in [`go.mod`](go.mod))
- No C compiler or CGO toolchain needed; SQLite is pure Go and requires no
  separate database server
- Optional: `make` for the [`Makefile`](Makefile) shortcuts
- Optional: `curl` for health-check commands
- Optional: Docker for building/running the container image
- Network access on the first `go mod download` to fetch Go modules
  (`go.mod` and `go.sum` are checked in)

## Layout

```text
backend/
  cmd/api/              # application entry point
  internal/config/      # env/.env configuration
  internal/database/    # SQLite/GORM setup, pragmas and migrations
  internal/handlers/    # HTTP handlers (health, sync)
  internal/middleware/  # Bearer token auth middleware
  internal/models/      # sync payload and record structs
  internal/repository/  # LWW sync persistence and queries
  internal/router/      # Gin route registration
```

## Fresh module setup

`go.mod` and `go.sum` are checked in. If starting from scratch:

```bash
cd backend
go mod init github.com/gleb-28/my_mood/backend
go get github.com/gin-gonic/gin gorm.io/gorm github.com/glebarez/sqlite github.com/joho/godotenv
go mod tidy
```

## Configure

The repository root [`.env`](../.env.example) is the single environment file
shared by local backend development, Docker Compose, and deployment. Copy the
example once from the repository root:

```bash
cp .env.example .env
```

`config.Load()` searches upward from the backend working directory for the
nearest `.env`, so running `go run ./cmd/api` from `backend/` loads the root
`.env` automatically. Existing environment variables take precedence.

Environment variables:

| Variable       | Default             | Purpose                               |
| -------------- | ------------------- | ------------------------------------- |
| `BACKEND_PORT` | `8080`              | HTTP listen port (1–65535)            |
| `DB_PATH`      | `./data/my_mood.db` | SQLite file; parent dir auto-created  |
| `GIN_MODE`     | `debug`             | `debug`, `release`, or `test`         |
| `API_KEY`      | — (required)        | Bearer token required by `/api/sync`  |

## Run

```bash
go run ./cmd/api
# or
make run
```

The API listens on `:8080`. SQLite runs with WAL mode, `busy_timeout=5000`
and `foreign_keys=ON`, and a single pooled connection to avoid writer
contention.

```bash
curl http://localhost:8080/api/health
# {"status":"ok"}
```

## Sync API

Both endpoints require `Authorization: Bearer <API_KEY>`:

- `POST /api/sync` accepts grouped arrays (`moods`, `scaleMetrics`, `checkIns`,
  `tags`, `tagGroups`, `appSettings`). Every record must include `id` (non-empty),
  `updatedAt` (positive Unix milliseconds), and optional `isDeleted`.
  Records are upserted atomically using LWW: the write is ignored when
  `updatedAt` is older than the stored record (`>=` overwrites). `isDeleted: true`
  stores a soft-delete tombstone instead of physically removing the row.
  Returns `200 {"status":"ok"}`.
- `GET /api/sync?since=<timestamp>` returns all records with
  `updatedAt > since` grouped in the same payload shape, ordered by `updatedAt`
  ascending within each group. `since` defaults to `0` when omitted; invalid or
  negative values return `400`. Tombstones are included so clients can delete
  local copies.

```bash
API_KEY=change-me
BASE=http://localhost:8080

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

## Docker

From the repository root:

```bash
docker build -t my_mood-backend ./backend
docker run --rm -p 8080:8080 \
  -e API_KEY=change-me \
  -v "$(pwd)/backend/data:/app/data" my_mood-backend
curl http://localhost:8080/api/health
```

The multi-stage [`Dockerfile`](Dockerfile) builds a static binary without CGO
(`CGO_ENABLED=0`) on `golang:1.27-alpine` and runs it on `alpine:3.22` with
`/app/data` available for the SQLite database. For the full stack with Nginx,
see [`../deploy/README.md`](../deploy/README.md).

## Checks

```bash
go test ./...
go vet ./...
make build
```

`SIGINT`/`SIGTERM` triggers a graceful HTTP shutdown with a 10-second timeout
and closes the database cleanly.

## Docs

- [Repository README](../README.md) — project overview and structure
- [Frontend README](../frontend/README.md) — Angular development and Nginx setup
- [Deploy README](../deploy/README.md) — Docker Compose and VPS deployment
- [Architecture](../docs/ARCHITECTURE.md) · [Data model](../docs/DATA.md)
