# my_mood frontend

angular 22 progressive web app (PWA) for `my_mood`: a mobile-first, local-first,
privacy-first mood tracker. no accounts, no cloud, no ads, no telemetry. all user
data lives in the browser (IndexedDB), so the app works offline after
the first sign-in. it is built to static files and served by Nginx, which
reverse-proxies `/api/` requests to the Go backend in
[`../backend/`](../backend/README.md). the app login screen verifies the root
`.env` `AUTH_TOKEN` through `/api/auth/verify` and caches it on the device; the
optional `SyncService` uses a separate `API_KEY` configured in Settings to
mirror records to `/api/sync` when enabled (sync is off by default).

## requirements

- node.js 24+ (matches the `node:24-alpine` docker build image)
- npm 10+ (`packageManager` is pinned to npm 10; `package-lock.json` is checked in)
- optional: docker for building/running the container image
- optional: the Go backend running on `localhost:8080` for `/api` endpoints
  during development (see [`../backend/README.md`](../backend/README.md))

no global Angular CLI install is required; use the local `npx`/`npm` scripts.

## local development

from a clone of the repository (see the root [README](../README.md#local-development)
for cloning and `.env` setup):

```bash
cd frontend
npm ci            # or: npm install
npm start         # ng serve → http://localhost:4200
```

the dev server uses [`proxy.conf.json`](proxy.conf.json) to forward `/api`
requests to `http://localhost:8080`. start the backend first if you need API
endpoints while developing; see [`../backend/README.md`](../backend/README.md).

## auth

the app is locked behind a single token login gate:

- the login screen (`features/auth/login`) sends the entered token to
  `GET /api/auth/verify` with `Authorization: Bearer <token>`. the backend
  compares it to the root `.env` `AUTH_TOKEN` (separate from sync `API_KEY`);
  missing/wrong tokens return `401`.
- on success the token is saved in device-local `localStorage` under
  `my_mood_auth_token` (never bundled, synced, or backed up). route guards protect
  all app pages and redirect unauthenticated visits to `/login`.
- the authenticated shell (`app-shell.component.ts`) and every feature route are
  lazy-loaded behind `authGuard`; the history routes are lazy-loaded too. before
  login the client only loads the Angular/main/auth/login chunks, never the log,
  history, settings, or sync chunks.
- the cached token unlocks the app on later visits without contacting the backend,
  so offline use works after the first successful sign-in. sign out from
  **Settings → About** to clear the token; local data and sync settings stay.
- to rotate the login token, update `AUTH_TOKEN` in the root `.env`, restart the
  stack, then sign out and sign in again with the new token on each device.
- the frontend-only build (`frontend-only` configuration) compiles with auth
  and the sync controls disabled: there is no login gate or sign-out control,
  and the app opens directly on `/log`. it needs no backend or tokens.

## sync

sync is optional and off by default. the PWA stays local-first and keeps all data
in IndexedDB; when enabled it calls `GET /api/sync` (full snapshot) or
`GET /api/sync?since=<cursor>` (incremental) and `POST /api/sync` with
`Authorization: Bearer <sync API_KEY>` from the Settings page (**Settings → Sync**).
the sync `API_KEY` is separate from the login `AUTH_TOKEN`; the backend rejects
equal values.

- **dev:** copy `.env.example` to the root `.env` and set distinct `AUTH_TOKEN`
  and `API_KEY` values (e.g. separate `openssl rand -hex 16` runs), start the Go
  backend on `localhost:8080` (the dev server's `proxy.conf.json` forwards
  `/api`), open <http://localhost:4200>, sign in with `AUTH_TOKEN`, then open
  **Settings → Sync**, paste `API_KEY` into **Sync API key**, keep **Server URL**
  `/api`, and enable the toggle.
- **production compose:** Nginx proxies same-origin `/api/` to the backend; sign
  in with `AUTH_TOKEN`, then configure **Sync API key** with `API_KEY` in Settings.
- **frontend-only build:** auth and the sync controls are disabled at build
  time (sync settings show an unavailable placeholder), so no `.env` tokens or
  backend are needed.
- **storage:** the sync config (`enabled`, `apiKey`, `apiBaseUrl`) is saved per
  device in `localStorage` under `my_mood_sync_config`; sync progress (server revision
  cursor, server database epoch, and last-synced time) lives under
  `my_mood_sync_state`; clear markers (`appliedClearAt`, `pendingClearAt`) live in the
  device-local IndexedDB `syncState` store; the login token lives under
  `my_mood_auth_token`. none of these are synced or included in backups.
- **when it runs:** after startup hydration once signed in, on enable or API key /
  server URL changes, and on **Sync now** as full reconciliations; on sign-in, on
  browser `online`, and 1 second after local data changes as incremental cycles
  (pull `since=<cursor>`, push only changed `dirty` records). it is not a periodic or
  closed-app background job. disabled sync or a signed-out session is a no-op;
  signing out aborts an active cycle and signing back in resumes sync when enabled.
  the server assigns record revisions and a database epoch; a lower cursor or changed
  epoch triggers a full re-sync, so clock skew or a reset backend database cannot hide
  changes. cycles are single-flight (coalescing triggers instead of overlapping), and
  transient failures (network, 408/425/429, 5xx) retry automatically with capped
  exponential backoff and jitter while permanent failures wait for the next trigger.
  identical replays are no-ops on the backend, so retries do not churn revisions.
- **merge & clear:** pull → apply clear marker (physical local clear when the marker
  advances) → last-write-wins merge with delete-wins ties → remove records at/below the
  marker → push changed records (or full raw snapshot on reconciliation), including
  tombstones for ordinary deletes. **Clear all data** physically empties the six
  IndexedDB stores and syncState marker in one transaction, then sends a global
  `clearedAt` + `knownClearedAt` marker; the backend physically deletes all rows and
  rejects stale pushes (`stale: true`, client re-pulls and retries), and other devices
  physically clear their local stores before merging post-clear records. backup restore
  is a global replacement too (physical local clear + advancing clear marker + fresh
  restored records stamped after it) and preserves the Daylio `imported` flag; clear-all
  and restore attempt an immediate full sync when enabled. see
  [`../docs/DATA.md`](../docs/DATA.md#frontend-sync-client) for sync progress,
  validation, tombstone, clear-marker, and error behavior and the root
  [`README.md`](../README.md#enable-sync-optional) for end-user setup steps.

## scripts

| command | purpose |
| --- | --- |
| `npm start` | angular dev server on `http://localhost:4200` with `/api` proxy |
| `npm run start:frontend-only` | dev server with the `frontend-only` configuration (auth and sync controls disabled) |
| `npm run build` | full-stack production build to `dist/my_mood/browser`; `postbuild` patches the service-worker shell config |
| `npm run build:frontend-only` | frontend-only build (auth and sync controls disabled) with the same service-worker patch |
| `npm run watch` | development build in watch mode |

## type checks

```bash
npx tsc --noEmit -p tsconfig.app.json
npx tsc --noEmit -p tsconfig.spec.json
```

## layout

```text
frontend/
  src/                  # angular app source (standalone components, signals, scss)
  src/environments/     # production vs frontend-only build flags (authEnabled, syncEnabled)
  public/               # PWA manifest, icons and Cloudflare Workers _headers
  scripts/              # postbuild service-worker shell patch script
  angular.json          # build/serve config, budgets, styles, PWA setup
  proxy.conf.json       # dev-server /api proxy to localhost:8080
  ngsw-config.json      # angular service worker asset groups
  nginx.conf            # production Nginx server + /api reverse proxy
  wrangler.toml         # Cloudflare Workers static assets config (frontend-only build)
  .node-version         # Node.js 24 version pin for Cloudflare builds
  Dockerfile            # multi-stage node build → Nginx runtime image
  .dockerignore
```

### key configuration files

- **`angular.json`** — production builds use `@angular/build:application` and
  enable the service worker (`ngsw-config.json`, skipped in development builds),
  include the `@fontsource/lato` styles and `src/styles/styles.scss`, and enforce
  initial bundle/style budgets. the `frontend-only` configuration replaces
  `src/environments/environment.ts` with `environment.frontend-only.ts`
  (`authEnabled: false`, `syncEnabled: false`). serve also exposes a
  `frontend-only` configuration using that build target, and uses
  `proxy.conf.json`.
- **`proxy.conf.json`** — development-only proxy mapping `/api` to the local Go
  backend at `http://localhost:8080`.
- **`nginx.conf`** — production server template:
  - dedicated `location = /healthz` liveness endpoint served by Nginx directly
    (`200 ok`, no backend needed);
  - SPA fallback to `index.html` for all routes;
  - reverse proxy `/api/` to `backend:${BACKEND_PORT}` (substituted by the
    official nginx entrypoint, default `8080`), with `client_max_body_size 10m`
    to match the backend sync payload cap; `backend` is resolved at request time
    via Docker DNS (`127.0.0.11`), so the frontend can run standalone and
    `/api/*` returns `502` until a backend exists;
  - gzip compression for text assets/JSON and basic security headers
    (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
    `Permissions-Policy`);
  - one-year immutable caching for hashed static assets and `no-cache,
    no-store, must-revalidate` for `index.html`, `ngsw.json`, the web manifest,
    and unhashed service-worker runtime scripts (`ngsw-worker.js`,
    `safety-worker.js`, `worker-basic.min.js`).
- **PWA updates** — `PwaUpdateService` checks for a new service worker every 2 minutes,
  shows the reload banner on `VERSION_READY`, and shows a one-time toast after reloading
  into the updated build. `APP_VERSION` in `src/app/core/app-version.ts` is shown in
  Settings and used by update notifications.
- **`ngsw-config.json` + `scripts/patch-ngsw-shell.mjs`** — PWA offline shell and
  eager/lazy chunk caching. the postbuild script moves entry chunks referenced
  by `index.html` (main, styles, modulepreloaded shared chunks) into the
  prefetched `app-shell` group so offline loading works after the first visit;
  lazy route chunks stay in the lazy `app-chunks` group with `updateMode: lazy`
  and download only on navigation, so the client does not fetch app feature
  chunks before login.

## docker

from the repository root:

```bash
docker build -t my_mood-frontend ./frontend
docker run --rm -p 8080:80 my_mood-frontend
curl http://localhost:8080/healthz
```

the multi-stage [`Dockerfile`](Dockerfile) runs `npm ci`, builds the bundle
selected by build arg `BUILD_CONFIGURATION` (`production` by default or
`frontend-only`) on `node:24-alpine` to `/app/dist/my_mood/browser`, then copies
it into a pinned stable Nginx image (`nginx:1.30.9-alpine` with its multi-arch
digest) with `nginx.conf` as an nginx config template. `BACKEND_PORT`
defaults to `8080` and can be overridden at runtime (`docker run -e
BACKEND_PORT=...`) to match the backend upstream port. to run the frontend
together with the backend and SQLite volume, use the root compose setup described
in [`../deploy/README.md`](../deploy/README.md), which pulls the published GHCR
images instead of building locally.

release tags publish `ghcr.io/gleb-28/my_mood-frontend` (production) and
`ghcr.io/gleb-28/my_mood-frontend-only` (frontend-only build) via
[`.github/workflows/release.yml`](../.github/workflows/release.yml) for
`linux/amd64` and `linux/arm64`.

to run only the frontend container without a backend using the published image:

```bash
docker compose -f docker-compose.frontend-only.yaml pull
docker compose -f docker-compose.frontend-only.yaml up -d
# open http://localhost:8877
curl http://localhost:8877/healthz   # ok
```

Nginx resolves `backend` at request time, so the container starts and serves the
PWA even when no backend is running; `/healthz` stays available and `/api/*`
returns `502` until a backend exists. the frontend-only compose file uses the
`my_mood-frontend-only` image, which was built with
`BUILD_CONFIGURATION=frontend-only` to disable auth and the sync controls, so
the app works locally without any backend or `.env` tokens.

## docs

- [repository README](../README.md) — project overview and structure
- [architecture](../docs/ARCHITECTURE.md) — pages, data flow, styling, backend and build
- [data model](../docs/DATA.md) — indexedDB schema, repositories, import/export formats
- [backend README](../backend/README.md) — go API setup and configuration
- [deploy README](../deploy/README.md) — docker Compose and VPS deployment
