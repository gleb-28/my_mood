# my_mood deployment

Deploy the full stack to a VPS over SSH. The server runs the Go backend and the
Nginx/Angular frontend via Docker Compose, with SQLite persisted under
`$VPS_PATH/backend/data/`.

## Prerequisites

- Local machine: `bash`, `rsync`, and `ssh` access to the VPS.
- VPS: Docker with the Compose plugin, and an SSH user that can run
  `docker compose` and write to `VPS_PATH`.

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

Docker Compose reads the root `.env` file on the server (see
[`.env.example`](../.env.example)). The deploy script requires a local root
`.env` and an existing `$VPS_PATH/.env` on the server before it syncs or builds
anything. The local `.env` is not synced; create the server file separately
(for example `cp .env.example .env` in `$VPS_PATH`).

To customize host port, API tokens, SQLite path, data directory, or Gin mode on
the server, create or edit `$VPS_PATH/.env` before deploying. `AUTH_TOKEN` (app
login, `/api/auth/verify`) and `API_KEY` (`/api/sync`) are both required, must be
different, and must be changed from the example placeholders for any existing
server `.env` (for example generate each with `openssl rand -hex 32`).

| Variable | Default | Purpose |
| --- | --- | --- |
| `AUTH_TOKEN` | — | Required Bearer token for app login (`/api/auth/verify`); must differ from `API_KEY` |
| `API_KEY` | — | Required Bearer token for `/api/sync`; must differ from `AUTH_TOKEN` |
| `FRONTEND_PORT` | `8877` | Host port published by Nginx |
| `BACKEND_PORT` | `8080` | Backend listen port inside the container and Nginx upstream port |
| `DB_PATH` | `./data/my_mood.db` | SQLite file inside the container (WORKDIR `/app`) |
| `GIN_MODE` | `release` | `debug`, `release`, or `test` |
| `BACKEND_DATA_DIR` | `./backend/data` | Host directory mounted at `/app/data` |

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
3. Syncs the repository with `rsync --delete`, excluding `.git`, `.env`,
   `deploy/deploy.env`, `node_modules`, `frontend/dist`, `frontend/.angular`,
   `backend/data`, `backend/bin`, and `docs`. Remote `backend/data` is preserved.
<<<<<<< HEAD
4. Requires a local root `.env` and a server `$VPS_PATH/.env` before syncing
   any files; deployment fails with instructions if either is missing. For
   full-stack deploys it also verifies that `AUTH_TOKEN` and `API_KEY` are set,
   non-empty, and different.
=======
4. On the server, checks for `$VPS_PATH/.env`; if missing, creates it from
   `.env.example` and warns you to review it. For full-stack deploys it also
   verifies that `AUTH_TOKEN` and `API_KEY` are set, non-empty, and different.
>>>>>>> 6146cfa3296d1e681963b87d9b5dcdb58fe1ff9d
5. Runs `docker compose -f <compose file> down`, `build --no-cache`, and
   `up -d --remove-orphans` using `docker-compose.yaml`, or
   `docker-compose.frontend.yaml` when `FRONTEND_ONLY=true`.

## Frontend-only deployment

To serve only the Angular PWA without the Go backend, set
`FRONTEND_ONLY=true` in `deploy/deploy.env` and run `make deploy`.
Locally, the equivalent is:

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
# open http://localhost:8877
curl http://localhost:8877/healthz   # ok
docker compose -f docker-compose.frontend.yaml down
```

`docker-compose.frontend.yaml` needs no backend and no `.env` tokens; it builds
the Angular app with the `frontend-only` configuration (auth disabled, sync
controls replaced by an unavailable placeholder) and uses `FRONTEND_PORT` from
the root `.env` if present. `/api/*` requests return `502` until a backend is
available, while local data works normally.

## Verify and operate

On the VPS:

```bash
cd /path/to/my_mood   # your VPS_PATH
curl http://127.0.0.1:8877/api/health   # {"status":"ok"}
docker compose ps
docker compose logs -f backend frontend
```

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
