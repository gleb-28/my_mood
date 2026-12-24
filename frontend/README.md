# my_mood frontend

Angular 21 progressive web app (PWA) for `my_mood`: a mobile-first, local-first
mood tracker. All user data lives in the browser (IndexedDB); the app is built
to static files and served by Nginx, which reverse-proxies `/api/` requests to
the Go backend in [`../backend/`](../backend/README.md).

## Requirements

- Node.js 20+ (matches the `node:20-alpine` Docker build image)
- npm 10+ (`packageManager` is pinned to npm 10; `package-lock.json` is checked in)
- Optional: Docker for building/running the container image
- Optional: the Go backend running on `localhost:8080` for `/api` endpoints
  during development (see [`../backend/README.md`](../backend/README.md))

No global Angular CLI install is required; use the local `npx`/`npm` scripts.

## Local development

```bash
cd frontend
npm ci            # or: npm install
npm start         # ng serve → http://localhost:4200
```

The dev server uses [`proxy.conf.json`](proxy.conf.json) to forward `/api`
requests to `http://localhost:8080`. Start the backend first if you need API
endpoints while developing; see [`../backend/README.md`](../backend/README.md).

### Scripts

| Command | Purpose |
| --- | --- |
| `npm start` | Angular dev server on `http://localhost:4200` with `/api` proxy |
| `npm run build` | Production build to `dist/my_mood/browser`; `postbuild` patches the service-worker shell config |
| `npm run watch` | Development build in watch mode |
| `npm run deploy` | Runs [`../deploy/deploy.sh`](../deploy/deploy.sh) |

### Type checks

```bash
npx tsc --noEmit -p tsconfig.app.json
npx tsc --noEmit -p tsconfig.spec.json
```

## Layout

```text
frontend/
  src/                  # Angular app source (standalone components, signals, scss)
  public/               # PWA manifest and icons copied into the build
  scripts/              # postbuild service-worker shell patch script
  angular.json          # build/serve config, budgets, styles, PWA setup
  proxy.conf.json       # dev-server /api proxy to localhost:8080
  ngsw-config.json      # Angular service worker asset groups
  nginx.conf            # production Nginx server + /api reverse proxy
  Dockerfile            # multi-stage Node build → Nginx runtime image
  .dockerignore
```

### Key configuration files

- **`angular.json`** — production builds enable the service worker
  (`ngsw-config.json`), include the `@fontsource` styles and `src/styles/styles.scss`,
  and enforce bundle/style budgets. Serve uses `proxy.conf.json`.
- **`proxy.conf.json`** — development-only proxy mapping `/api` to the local Go
  backend at `http://localhost:8080`.
- **`nginx.conf`** — production server template: dedicated `/healthz` liveness
  endpoint (served by Nginx without the backend), SPA fallback to `index.html`,
  reverse proxy `/api/` to `backend:${BACKEND_PORT}` (substituted by the official
  nginx entrypoint, default `8080`), long-lived caching for hashed assets, and
  no-cache headers for `index.html`/`ngsw.json`.
- **`ngsw-config.json` + `scripts/patch-ngsw-shell.mjs`** — PWA offline shell and
  eager/lazy chunk caching. The postbuild script moves entry chunks referenced
  by `index.html` into the prefetched `app-shell` group so offline loading works
  after the first visit.

## Docker

From the repository root:

```bash
docker build -t my_mood-frontend ./frontend
docker run --rm -p 8080:80 my_mood-frontend
```

The multi-stage [`Dockerfile`](Dockerfile) runs `npm ci`, builds the production
bundle to `/app/dist/my_mood/browser`, then copies it into `nginx:alpine` with
`nginx.conf` as an nginx config template. `BACKEND_PORT` defaults to `8080` and
can be overridden at runtime (`docker run -e BACKEND_PORT=...`) to match the
backend upstream port. To run the frontend together with the backend and SQLite
volume, use the root compose setup described in [`../deploy/README.md`](../deploy/README.md).

To run only the frontend container without a backend:

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
```

Nginx resolves `backend` at request time, so the container starts and serves the
PWA even when no backend is running; `/healthz` stays available and `/api/*`
returns `502` until a backend exists.

## Docs

- [Repository README](../README.md) — project overview and structure
- [Architecture](../docs/ARCHITECTURE.md) — pages, data flow, styling
- [Data model](../docs/DATA.md) — IndexedDB schema, repositories, import/export formats
- [Backend README](../backend/README.md) — Go API setup and configuration
- [Deploy README](../deploy/README.md) — Docker Compose and VPS deployment
