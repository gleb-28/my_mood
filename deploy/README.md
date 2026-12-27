# my_mood deployment

Deploy the full stack to a VPS over SSH. The server runs the Go backend and the
Nginx/Angular frontend via Docker Compose, with SQLite persisted under
`$VPS_PATH/backend/data/`.

## Prerequisites

- Local machine: `bash`, `rsync`, and `ssh` access to the VPS.
- VPS: Docker with the Compose plugin, outbound access to `ghcr.io`, and an SSH
  user that can run `docker compose` and write to `VPS_PATH`.

## Published images

Release tags (`v*`) trigger [`.github/workflows/release.yml`](../.github/workflows/release.yml),
which builds and pushes multi-arch (`linux/amd64`, `linux/arm64`) images to GitHub
Container Registry and creates a GitHub release:

- `ghcr.io/gleb-28/my_mood-backend` — Go API
- `ghcr.io/gleb-28/my_mood-frontend` — Angular PWA + Nginx (full-stack build, auth enabled)
- `ghcr.io/gleb-28/my_mood-frontend-only` — Angular PWA + Nginx (frontend-only build, auth disabled)

Images are tagged with the release version (`1.0.0`), `major.minor` (`1.0`),
major (`1`), short commit SHA, and `latest` for stable releases. Both Compose
files default to `latest`; set `IMAGE_TAG=1.0.0` in the server `.env` (or the
shell environment for frontend-only) to pin a release. GHCR packages must be
public for anonymous pulls, or the VPS must be logged in with
`docker login ghcr.io` using a token with `read:packages`.

## Configure the target

```bash
cp deploy/deploy.env.example deploy/deploy.env
```

Fill in `deploy/deploy.env`:

| Variable | Purpose |
| --- | --- |
| `VPS_USER` | SSH user on the server (must be able to run Docker Compose and write `VPS_PATH`) |
| `VPS_HOST` | Server hostname or IP |
| `VPS_PATH` | Absolute target directory, e.g. `/home/my_mood` |
| `FRONTEND_ONLY` | `false` by default; set `true` to deploy only the frontend (`docker-compose.frontend.yaml`) |

`deploy/deploy.env` stays local and is ignored by Git and excluded from sync.

## Server runtime configuration

For full-stack deploys, Docker Compose reads the root `.env` file on the server
(see [`.env.example`](../.env.example)). The deploy script checks that a local
root `.env` exists before syncing and requires `$VPS_PATH/.env` on the server,
but it never uploads or overwrites the server file. Create it on the server
separately (`cp .env.example .env` in `$VPS_PATH`, then edit it) and set the
tokens there. Frontend-only deploys need no `.env` file locally or on the server.

To customize host port, API tokens, SQLite path, data directory, or Gin mode on
the server, create or edit `$VPS_PATH/.env` before deploying. `AUTH_TOKEN` (app
login, `/api/auth/verify`) and `API_KEY` (`/api/sync`) are both required, must be
different, and must be changed from the example placeholders for any existing
server `.env` (for example generate each with `openssl rand -hex 16`).

| Variable | Default | Purpose |
| --- | --- | --- |
| `AUTH_TOKEN` | — | Required Bearer token for app login (`/api/auth/verify`); must differ from `API_KEY` |
| `API_KEY` | — | Required Bearer token for `/api/sync`; must differ from `AUTH_TOKEN` |
| `FRONTEND_PORT` | `8877` | Host port published by Nginx |
| `BACKEND_PORT` | `8080` | Backend listen port inside the container and Nginx upstream port |
| `DB_PATH` | `./data/my_mood.db` | SQLite file inside the container (WORKDIR `/app`) |
| `GIN_MODE` | `release` | `debug`, `release`, or `test` |
| `BACKEND_DATA_DIR` | `./backend/data` | Host directory mounted at `/app/data` |
| `IMAGE_TAG` | `latest` | GHCR image tag to pull (`latest` or a release such as `1.0.0`) |

## Deploy

From the repository root:

```bash
make deploy
# or
./deploy/deploy.sh
```

The script:

1. Validates `deploy/deploy.env`, required project files, `ssh`/`rsync`, SSH
   access, and Docker Compose on the VPS.
2. Creates `VPS_PATH` if needed.
3. For full-stack deploys, requires the server `$VPS_PATH/.env` and preserves
   it untouched (frontend-only deploys skip this). Syncs `docker-compose.yaml` /
   `docker-compose.frontend.yaml`, `.env.example`, and the rest of the runtime
   and build files with `rsync --delete`, excluding `.git`, `.github`,
   `.vscode`, `.idea`, `.angular`, `.prettierrc`, `.editorconfig`, `.gitignore`,
   Markdown, `docs`, `deploy`, `Makefile`, `.env`, `node_modules`,
   `frontend/dist`, `backend/data`, and `backend/bin`. Remote `backend/data` is
   preserved, and stale editor/tool cache files are removed on the server.
4. Requires a local root `.env` and validates server `AUTH_TOKEN` and `API_KEY`
   (set, non-empty, and different) for full-stack deploys; frontend-only deploys
   skip all `.env` checks.
5. Pulls the published images with `docker compose -f <compose file> pull`
   while the existing containers keep running (a failed pull leaves the current
   stack up), then starts/recreates services with `up -d --remove-orphans`.

## Frontend-only deployment

To serve only the Angular PWA without the Go backend, set
`FRONTEND_ONLY=true` in `deploy/deploy.env` and run `make deploy`.
Locally, the equivalent is:

```bash
docker compose -f docker-compose.frontend.yaml pull
docker compose -f docker-compose.frontend.yaml up -d
# open http://localhost:8877
curl http://localhost:8877/healthz   # ok
docker compose -f docker-compose.frontend.yaml down
```

`docker-compose.frontend.yaml` uses the published
`ghcr.io/gleb-28/my_mood-frontend-only` image (built with the `frontend-only`
configuration: auth disabled, sync controls replaced by an unavailable
placeholder). It needs no backend and no `.env` tokens; the deploy script skips
all `.env` checks in this mode. It uses `IMAGE_TAG` from the root `.env` if
present and `FRONTEND_PORT` from the environment or root `.env`. Nginx still
forwards `/api/*` (returning `502` until a backend is available), while local
data works normally.

## Verify and operate

On the VPS:

```bash
cd /path/to/my_mood   # your VPS_PATH
curl http://127.0.0.1:8877/api/health   # {"status":"ok"}
docker compose ps
docker compose logs -f backend frontend
```

Compose configures `json-file` log rotation for every service (`max-size: 10m`,
`max-file: 3`), so container logs stay bounded on the VPS. Nginx caps API
request bodies at 10 MiB to match the backend sync limit, serves gzip-compressed
assets/API responses, sends basic security headers, and never long-caches
unhashed PWA runtime files (`ngsw-worker.js`, `ngsw.json`, `index.html`, the
manifest).

Open `http://<VPS_HOST>:8877` in a browser (or the configured `FRONTEND_PORT`)
and sign in with the `AUTH_TOKEN` stored in `$VPS_PATH/.env`
(`grep '^AUTH_TOKEN=' $VPS_PATH/.env`). To redeploy, rerun `make deploy`;
existing SQLite data in `$VPS_PATH/backend/data/` is preserved. To stop the stack
on the server, run `docker compose down` from `$VPS_PATH`.

After signing in, optional sync can be configured from **Settings → Sync**:
paste `API_KEY` from `$VPS_PATH/.env` into **Sync API key**, keep **Server URL**
at `/api` (Nginx proxies it to the backend), and toggle **Sync with server** on.
sync uses the separate `API_KEY`, not the login token. repeat sign-in and sync
setup on each device with the same backend URL, `AUTH_TOKEN` login token, and
`API_KEY` sync token. to rotate the login token, update `AUTH_TOKEN` in
`$VPS_PATH/.env`, restart the stack with `docker compose up -d`, then sign out
and sign in again with the new token on every device; rotate `API_KEY` and update
**Settings → Sync** on each device the same way. a frontend-only deployment
(`FRONTEND_ONLY=true`) builds with auth disabled and a sync placeholder, so it
needs no backend or tokens.
