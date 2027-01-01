# my_mood deployment

deploy the full stack to a VPS over SSH. the server runs the Go backend and the
Nginx/Angular frontend via Docker Compose, with SQLite persisted under
`$VPS_PATH/backend/data/`.

`deploy/deploy.sh` is optional and only needed when you set up the project on
one machine and deploy it to another machine over SSH. To run Compose directly
on the target machine, follow the quick installation in the main
[`README.md`](../README.md) and skip this script.

## prerequisites

- local machine: `bash`, `rsync`, and `ssh` access to the VPS.
- VPS: Docker with the Compose plugin, outbound access to `ghcr.io`, and an SSH
  user that can run `docker compose` and write to `VPS_PATH`.

## published images

release tags (`v*`) trigger [`.github/workflows/release.yml`](../.github/workflows/release.yml),
which builds and pushes multi-arch (`linux/amd64`, `linux/arm64`) images to GitHub
Container Registry and creates a GitHub release:

- `ghcr.io/gleb-28/my_mood-backend` — Go API
- `ghcr.io/gleb-28/my_mood-frontend` — Angular PWA + Nginx (full-stack build, auth enabled)
- `ghcr.io/gleb-28/my_mood-frontend-only` — Angular PWA + Nginx (frontend-only build, auth and sync controls disabled)

images are tagged with the release version (`1.0.3`), `major.minor` (`1.0`),
major (`1`), short commit SHA, and `latest` for stable releases. both Compose
files default to `latest`; set `IMAGE_TAG=1.0.3` in the server `.env` (or the
shell environment for frontend-only) to pin a release. GHCR packages must be
public for anonymous pulls, or the VPS must be logged in with
`docker login ghcr.io` using a token with `read:packages`.

## configure the target

```bash
cp deploy/deploy.env.example deploy/deploy.env
```

fill in `deploy/deploy.env`:

| variable        | purpose                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------- |
| `VPS_USER`      | SSH user on the server (must be able to run Docker Compose and write `VPS_PATH`)            |
| `VPS_HOST`      | server hostname or IP                                                                       |
| `VPS_PATH`      | absolute target directory, e.g. `/home/my_mood`                                             |
| `FRONTEND_ONLY` | `false` by default; set `true` to deploy only the frontend (`docker-compose.frontend-only.yaml`) |

`deploy/deploy.env` stays local and is ignored by Git and excluded from sync.

## server runtime configuration

for full-stack deploys, Docker Compose reads the root `.env` file on the server
(see [`.env.example`](../.env.example)). the deploy script checks that a local
root `.env` exists before syncing and requires `$VPS_PATH/.env` on the server,
but it never uploads or overwrites the server file. create it on the server
separately (`cp .env.example .env` in `$VPS_PATH`, then edit it) and set the
tokens there. frontend-only deploys need no `.env` file locally or on the server.

to customize host port, API tokens, SQLite path, data directory, or Gin mode on
the server, create or edit `$VPS_PATH/.env` before deploying. `AUTH_TOKEN` (app
login, `/api/auth/verify`) and `API_KEY` (`/api/sync`) are both required, must be
different, and must be changed from the example placeholders for any existing
server `.env` (for example generate each with `openssl rand -hex 16`).

| variable           | default             | purpose                                                                              |
| ------------------ | ------------------- | ------------------------------------------------------------------------------------ |
| `AUTH_TOKEN`       | —                   | required Bearer token for app login (`/api/auth/verify`); must differ from `API_KEY` |
| `API_KEY`          | —                   | required Bearer token for `/api/sync`; must differ from `AUTH_TOKEN`                 |
| `FRONTEND_PORT`    | `8877`              | host port published by Nginx                                                         |
| `BACKEND_PORT`     | `8080`              | backend listen port inside the container and Nginx upstream port                     |
| `DB_PATH`          | `./data/my_mood.db` | SQLite file inside the container (WORKDIR `/app`)                                    |
| `GIN_MODE`         | `release`           | `debug`, `release`, or `test`                                                        |
| `BACKEND_DATA_DIR` | `./backend/data`    | host directory mounted at `/app/data`                                                |
| `IMAGE_TAG`        | `latest`            | GHCR image tag to pull (`latest` or a release such as `1.0.0`)                       |
| `LOG_TO_FILE`      | `false`             | set `true` to write combined frontend/backend logs to `./logs/app.log`               |
| `LOG_LEVEL`        | `info`              | `info` or `debug` for both frontend and backend logging                              |

## deploy

from the repository root:

```bash
make deploy
# or
./deploy/deploy.sh
```

the script:

1. validates `deploy/deploy.env`, required project files, `ssh`/`rsync`, SSH
   access, and Docker Compose on the VPS.
2. creates `VPS_PATH` if needed.
3. for full-stack deploys, requires the server `$VPS_PATH/.env` and preserves
   it untouched (frontend-only deploys skip this). syncs `docker-compose.yaml` /
   `docker-compose.frontend-only.yaml`, `.env.example`, and the rest of the runtime
   and build files with `rsync --delete`, excluding `.git`, `.github`,
   `.vscode`, `.idea`, `.angular`, `.prettierrc`, `.editorconfig`, `.gitignore`,
   Markdown, `docs`, `deploy`, `Makefile`, `.env`, `node_modules`,
   `frontend/dist`, `backend/data`, `logs`, and `backend/bin`. remote
   `backend/data` and `logs` are preserved, and stale editor/tool cache files are
   removed on the server.
4. requires a local root `.env` and validates server `AUTH_TOKEN` and `API_KEY`
   (set, non-empty, and different) for full-stack deploys; frontend-only deploys
   skip all `.env` checks.
5. pulls the published images with `docker compose -f <compose file> pull`
   while the existing containers keep running (a failed pull leaves the current
   stack up), then starts/recreates services with `up -d --remove-orphans`.

## frontend-only deployment

to serve only the Angular PWA without the Go backend, set
`FRONTEND_ONLY=true` in `deploy/deploy.env` and run `make deploy`.
locally, the equivalent is:

```bash
docker compose -f docker-compose.frontend-only.yaml pull
docker compose -f docker-compose.frontend-only.yaml up -d
# open http://localhost:8877
curl http://localhost:8877/healthz   # ok
docker compose -f docker-compose.frontend-only.yaml down
```

`docker-compose.frontend-only.yaml` uses the published
`ghcr.io/gleb-28/my_mood-frontend-only` image (built with the `frontend-only`
configuration: auth and sync controls disabled; sync settings show an
unavailable placeholder). it needs no backend and no `.env` tokens; the deploy
script skips all `.env` checks in this mode. it uses `IMAGE_TAG` from the root
`.env` if present and `FRONTEND_PORT` from the environment or root `.env`. Nginx
still forwards `/api/*` (returning `502` until a backend is available), while
local data works normally.

## reverse proxy

use [Caddy](https://caddyserver.com/) or your preferred reverse proxy to put
HTTPS in front of the frontend container and proxy all paths to
`http://127.0.0.1:8877` (or your configured `FRONTEND_PORT`). the frontend Nginx
already proxies `/api/` to the backend, so no separate backend rule is needed.

Caddy handles certificates automatically:

```caddyfile
mood.example.com {
    reverse_proxy 127.0.0.1:8877
}
```

Any reverse proxy works; for example Nginx:

```nginx
server {
    listen 443 ssl;
    server_name mood.example.com;

    # ssl_certificate ...;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:8877;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

HTTPS is required for PWA/service worker installation. if you expose the Docker
port directly instead, restrict it with a firewall.

## verify and operate

on the VPS:

```bash
cd /path/to/my_mood   # your VPS_PATH
curl http://127.0.0.1:8877/api/health   # {"status":"ok"}
docker compose ps
tail -f logs/app.log
```

File logging is disabled by default. Set `LOG_TO_FILE=true` in `.env` to write
frontend and backend logs to `./logs/app.log` with the same
`timestamp LEVEL service message` format; `LOG_LEVEL=debug` enables debug
output. Docker `json-file` logging is disabled. Nginx caps API request bodies at 10 MiB to match the
backend sync limit, serves gzip-compressed assets/API responses, sends basic
security headers, and never long-caches unhashed PWA runtime files
(`ngsw-worker.js`, `ngsw.json`, `index.html`, the manifest).

open `http://<VPS_HOST>:8877` in a browser (or the configured `FRONTEND_PORT`)
and sign in with the `AUTH_TOKEN` stored in `$VPS_PATH/.env`
(`grep '^AUTH_TOKEN=' $VPS_PATH/.env`). to redeploy, rerun `make deploy`;
existing SQLite data in `$VPS_PATH/backend/data/` is preserved. to stop the stack
on the server, run `docker compose down` from `$VPS_PATH`.

after signing in, optional sync can be configured from **Settings → Sync**:
paste `API_KEY` from `$VPS_PATH/.env` into **Sync API key**, keep **Server URL**
at `/api` (Nginx proxies it to the backend), and toggle **Sync with server** on.
sync uses the separate `API_KEY`, not the login token. repeat sign-in and sync
setup on each device with the same backend URL, `AUTH_TOKEN` login token, and
`API_KEY` sync token. to rotate the login token, update `AUTH_TOKEN` in
`$VPS_PATH/.env`, restart the stack with `docker compose up -d`, then sign out
and sign in again with the new token on every device; rotate `API_KEY` and update
**Settings → Sync** on each device the same way. a frontend-only deployment
(`FRONTEND_ONLY=true`) builds with auth and the sync controls disabled, so it
needs no backend or tokens.
