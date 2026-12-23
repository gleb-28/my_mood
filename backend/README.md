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
  cmd/api/            # application entry point
  internal/config/    # env/.env configuration
  internal/database/  # SQLite/GORM setup and pragmas
  internal/handlers/  # HTTP handlers
  internal/models/    # GORM models (future)
  internal/router/    # Gin route registration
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

```bash
cd backend
cp .env.example .env
```

Environment variables (existing env vars override `.env`):

| Variable       | Default             | Purpose                               |
| -------------- | ------------------- | ------------------------------------- |
| `BACKEND_PORT` | `8080`              | HTTP listen port (1–65535)            |
| `DB_PATH`      | `./data/my_mood.db` | SQLite file; parent dir auto-created  |
| `GIN_MODE`     | `debug`             | `debug`, `release`, or `test`         |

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

## Docker

From the repository root:

```bash
docker build -t my_mood-backend ./backend
docker run --rm -p 8080:8080 -v "$(pwd)/backend/data:/app/data" my_mood-backend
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
