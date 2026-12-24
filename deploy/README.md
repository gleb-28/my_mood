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
[`.env.example`](../.env.example)). During deployment, when no server `.env`
exists, `deploy.sh` runs `scripts/create-env.sh` on the server: it copies
`.env.example` to `$VPS_PATH/.env` and generates a random `API_KEY`. existing
server `.env` files are preserved, and the local `.env` is not synced.

To customize host port, API key, SQLite path, data directory, or Gin mode on
the server, create or edit `$VPS_PATH/.env` before deploying. `API_KEY` is
required; if creating the file manually, replace the `change-me` placeholder
with a strong secret (or run `./scripts/create-env.sh` on the server).

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_KEY` | — | Required Bearer token protecting `/api/sync` |
| `FRONTEND_PORT` | `8877` | Host port published by Nginx |
| `BACKEND_PORT` | `8080` | Backend listen port inside the container and Nginx upstream port |
| `DB_PATH` | `./data/my_mood.db` | SQLite file inside the container (WORKDIR `/app`) |
| `GIN_MODE` | `release` | `debug`, `release`, or `test` |
| `BACKEND_DATA_DIR` | `./backend/data` | Host directory mounted at `/app/data` |

## Deploy

From the repository root:

```bash
./deploy/deploy.sh
```

Or from `frontend/`:

```bash
npm run deploy
```

The script:

1. Validates `deploy/deploy.env` and checks SSH access plus Docker Compose on the VPS.
2. Creates `VPS_PATH` if needed.
3. Syncs the repository with `rsync --delete`, excluding `.git`, `.env`,
   `deploy/deploy.env`, `node_modules`, `frontend/dist`, `frontend/.angular`,
   `backend/data`, `backend/bin`, and `docs`. Remote `backend/data` is preserved.
4. On the server, creates `$VPS_PATH/.env` via `scripts/create-env.sh` if
   missing (copies `.env.example` and generates a random `API_KEY`).
5. Runs `docker compose -f <compose file> down`, `build --no-cache`, and
   `up -d` using `docker-compose.yaml`, or `docker-compose.frontend.yaml` when
   `FRONTEND_ONLY=true`.

## Frontend-only deployment

To serve only the Angular PWA without the Go backend, set
`FRONTEND_ONLY=true` in `deploy/deploy.env` and run `./deploy/deploy.sh`.
Locally, the equivalent is:

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
# open http://localhost:8877
curl http://localhost:8877/healthz   # ok
docker compose -f docker-compose.frontend.yaml down
```

`docker-compose.frontend.yaml` needs no `API_KEY`; it uses `FRONTEND_PORT` from
the root `.env` if present. The app works offline/local-first; `/api/*` requests
return `502` until a backend is available.

## Verify and operate

On the VPS:

```bash
cd /path/to/my_mood   # your VPS_PATH
curl http://127.0.0.1:8877/api/health   # {"status":"ok"}
docker compose ps
docker compose logs -f backend frontend
```

Open `http://<VPS_HOST>:8877` in a browser (or the configured `FRONTEND_PORT`).
To redeploy, rerun `./deploy/deploy.sh`; existing SQLite data in
`$VPS_PATH/backend/data/` is preserved. To stop the stack on the server, run
`docker compose down` from `$VPS_PATH`.

To enable sync after deployment, open **Settings → Sync** in the app, enter the
`API_KEY` stored in `$VPS_PATH/.env`, keep **Server URL** at `/api` (Nginx
proxies it to the backend), and toggle **Sync with server** on. repeat on each
device with the same key. to rotate the key, update `API_KEY` in
`$VPS_PATH/.env`, restart the stack with `docker compose up -d`, and update the
key on every device. the frontend-only deployment (`FRONTEND_ONLY=true`) has no
backend and remains local-only.
