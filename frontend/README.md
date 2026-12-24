# my_mood frontend

angular 21 progressive web app (PWA) for `my_mood`: a mobile-first, local-first
mood tracker. all user data lives in the browser (IndexedDB), so the app works
offline and without any backend. it is built to static files and served by
Nginx, which reverse-proxies `/api/` requests to the optional Go backend in
[`../backend/`](../backend/README.md). an optional `SyncService` can mirror
records to `/api/sync` when enabled with a device-local API key; sync is off by
default and configured from the Settings page.

## requirements

- node.js 20+ (matches the `node:20-alpine` docker build image)
- npm 10+ (`packageManager` is pinned to npm 10; `package-lock.json` is checked in)
- optional: docker for building/running the container image
- optional: the Go backend running on `localhost:8080` for `/api` endpoints
  during development (see [`../backend/README.md`](../backend/README.md))

no global Angular CLI install is required; use the local `npx`/`npm` scripts.

## local development

```bash
cd frontend
npm ci            # or: npm install
npm start         # ng serve → http://localhost:4200
```

the dev server uses [`proxy.conf.json`](proxy.conf.json) to forward `/api`
requests to `http://localhost:8080`. start the backend first if you need API
endpoints while developing; see [`../backend/README.md`](../backend/README.md).

## sync

sync is optional and off by default. the PWA stays local-first and keeps all data
in IndexedDB; when enabled it calls `GET /api/sync?since=<last-pulled-timestamp>`
and `POST /api/sync` with `Authorization: Bearer <apiKey>` from the Settings page
(**Settings → Sync**).

- **dev:** start the Go backend on `localhost:8080` (the dev server's
  `proxy.conf.json` forwards `/api`), open <http://localhost:4200> → Settings →
  Sync, enter the root `.env` `API_KEY`, keep **Server URL** `/api`, and enable the
  toggle.
- **production compose:** Nginx proxies same-origin `/api/` to the backend; use
  the same `API_KEY` in Settings. frontend-only mode has no backend, so sync
  cannot be used there (the app remains fully functional locally).
- **storage:** the config (`enabled`, `apiKey`, `apiBaseUrl`) is saved per device
  in `localStorage` under `my_mood_sync_config`; sync progress (the last-pulled
  timestamp) and last-synced time live under `my_mood_sync_state`. neither is
  synced or included in backups.
- **when it runs:** after startup hydration, on enable/credential changes, on
  browser `online`, 1 second after local data changes, and on **Sync now**; it is
  not a periodic or closed-app background job. disabled sync is a no-op.
- **merge:** pull → last-write-wins merge → full raw snapshot push (including
  tombstones). see [`../docs/DATA.md`](../docs/DATA.md#frontend-sync-client) for
  sync progress, validation, tombstone, and error behavior and the root
  [`README.md`](../README.md#enable-sync-optional) for end-user setup steps.

### scripts

| command | purpose |
| --- | --- |
| `npm start` | angular dev server on `http://localhost:4200` with `/api` proxy |
| `npm run build` | production build to `dist/my_mood/browser`; `postbuild` patches the service-worker shell config |
| `npm run watch` | development build in watch mode |
| `npm run deploy` | runs [`../deploy/deploy.sh`](../deploy/deploy.sh) |

### type checks

```bash
npx tsc --noEmit -p tsconfig.app.json
npx tsc --noEmit -p tsconfig.spec.json
```

## layout

```text
frontend/
  src/                  # angular app source (standalone components, signals, scss)
  public/               # PWA manifest and icons copied into the build
  scripts/              # postbuild service-worker shell patch script
  angular.json          # build/serve config, budgets, styles, PWA setup
  proxy.conf.json       # dev-server /api proxy to localhost:8080
  ngsw-config.json      # angular service worker asset groups
  nginx.conf            # production Nginx server + /api reverse proxy
  Dockerfile            # multi-stage node build → Nginx runtime image
  .dockerignore
```

### key configuration files

- **`angular.json`** — production builds use `@angular/build:application` and
  enable the service worker (`ngsw-config.json`, skipped in development builds),
  include the `@fontsource/lato` styles and `src/styles/styles.scss`, and enforce
  initial bundle/style budgets. serve uses `proxy.conf.json`.
- **`proxy.conf.json`** — development-only proxy mapping `/api` to the local Go
  backend at `http://localhost:8080`.
- **`nginx.conf`** — production server template:
  - dedicated `location = /healthz` liveness endpoint served by Nginx directly
    (`200 ok`, no backend needed);
  - SPA fallback to `index.html` for all routes;
  - reverse proxy `/api/` to `backend:${BACKEND_PORT}` (substituted by the
    official nginx entrypoint, default `8080`); `backend` is resolved at request
    time via Docker DNS (`127.0.0.11`), so the frontend can run standalone and
    `/api/*` returns `502` until a backend exists;
  - one-year immutable caching for hashed static assets and `no-cache,
    no-store, must-revalidate` for `index.html` / `ngsw.json`.
- **`ngsw-config.json` + `scripts/patch-ngsw-shell.mjs`** — PWA offline shell and
  eager/lazy chunk caching. the postbuild script moves entry chunks referenced
  by `index.html` (main, styles, modulepreloaded shared chunks) into the
  prefetched `app-shell` group so offline loading works after the first visit;
  lazy route chunks stay in `app-chunks` and download on navigation.

## docker

from the repository root:

```bash
docker build -t my_mood-frontend ./frontend
docker run --rm -p 8080:80 my_mood-frontend
curl http://localhost:8080/healthz
```

the multi-stage [`Dockerfile`](Dockerfile) runs `npm ci`, builds the production
bundle to `/app/dist/my_mood/browser`, then copies it into `nginx:alpine` with
`nginx.conf` as an nginx config template. `BACKEND_PORT` defaults to `8080` and
can be overridden at runtime (`docker run -e BACKEND_PORT=...`) to match the
backend upstream port. to run the frontend together with the backend and SQLite
volume, use the root compose setup described in
[`../deploy/README.md`](../deploy/README.md).

to run only the frontend container without a backend:

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
# open http://localhost:8877
curl http://localhost:8877/healthz   # ok
```

Nginx resolves `backend` at request time, so the container starts and serves the
PWA even when no backend is running; `/healthz` stays available and `/api/*`
returns `502` until a backend exists. the frontend-only compose file needs no
`API_KEY` and uses `FRONTEND_PORT` from the root `.env` if present.

## docs

- [repository README](../README.md) — project overview and structure
- [architecture](../docs/ARCHITECTURE.md) — pages, data flow, styling, backend and build
- [data model](../docs/DATA.md) — indexedDB schema, repositories, import/export formats
- [backend README](../backend/README.md) — go API setup and configuration
- [deploy README](../deploy/README.md) — docker Compose and VPS deployment
