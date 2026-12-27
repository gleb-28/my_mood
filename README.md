<p align="center">
  <img src="logo.png" alt="my_mood logo" width="160">
</p>

# my_mood

[![ci](https://github.com/gleb-28/my_mood/actions/workflows/ci.yml/badge.svg)](https://github.com/gleb-28/my_mood/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/gleb-28/my_mood)](LICENSE)
[![angular](https://img.shields.io/badge/angular-22-dd0031?logo=angular&logoColor=white)](https://angular.dev)
[![go](https://img.shields.io/badge/go-1.27-00add8?logo=go&logoColor=white)](https://go.dev)
[![Boosty](https://img.shields.io/badge/Boosty-support%20me-F15F2C)](https://boosty.to/gleb28)

**a mobile-first, local-first, privacy-first, minimalist yet visually rich analytics self-hosted mood tracking PWA**

my_mood is a private space to reflect on your day. log one mood a day, with
optional custom scale metrics, check-ins, grouped tags and a note. review your
history through a calendar, counts charts and a heatmap without ever worrying
about data privacy.

**no accounts, no cloud — your data stays on your device by default.** the
optional self-hosted Go backend can sync records between your
devices.

**free, no ads, no telemetry:** no ads, no analytics, no tracking — nothing is
collected or sent anywhere.

## screenshots

<table>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/mood-log.webp" alt="my_mood log page showing today's mood entry" width="260"><br>
      <sub>log — today's mood, trackers, check-ins, tags and note</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/day-entry.webp" alt="day entry modal for editing a past day" width="260"><br>
      <sub>day entry — view, create or edit any past day from the calendar</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/history-calendar.webp" alt="history month view with mood-dot calendar and mood counts" width="260"><br>
      <sub>history — mood-dot calendar and mood counts</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/history-graphs.webp" alt="mood and stress graphs in history month view" width="260"><br>
      <sub>history — mood and custom metric graphs</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/history-checkins-tags.webp" alt="check-in strips, tag statistics and entry log history" width="260"><br>
      <sub>history — check-in strips, tag statistics and entry log</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/history-year-overview.webp" alt="history year view with mood heatmap, counts and graph" width="260"><br>
      <sub>year view — mood heatmap, yearly counts and mood graph</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/year-heatmap.webp" alt="year mood heatmap in months layout" width="260"><br>
      <sub>year heatmap — weeks or months layout</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/mood-averages.webp" alt="average monthly and average daily mood bar charts" width="260"><br>
      <sub>statistics — average monthly and weekday mood</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/settings-trackers.webp" alt="settings page for scale trackers, check-ins, tag groups and tags" width="260"><br>
      <sub>settings — scale trackers, check-ins, tag groups and tags</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/settings-sync.webp" alt="settings page with optional self-hosted sync controls" width="260"><br>
      <sub>settings — optional self-hosted sync</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/settings-data.webp" alt="settings page with CSV export, Daylio import and JSON backup controls" width="260"><br>
      <sub>settings — CSV export, Daylio import, JSON backup and restore</sub>
    </td>
    <td align="center" width="33%">
      <img src="screenshots/settings-about.webp" alt="settings about section with privacy info, version and sign out" width="260"><br>
      <sub>settings — privacy info, version and sign out</sub>
    </td>
  </tr>
</table>

## features

- 🌤 **daily mood logging:** log one 1–5 mood per day with optional custom metrics,
  check-ins, tags and a note; edit today's entry or tap any past calendar day to
  view, create, edit or delete that day's entry.
- 📊 **custom metrics:** built-in "stress" and "energy" presets plus custom scale
  metrics with configurable range, icons or emoji, and colors.
- ✅ **check-ins:** simple yes/no toggles to build and track daily routines.
- 🏷 **grouped tags:** organize your days with custom, color-coded tag groups.
- 📅 **visual history:**
  - week / month / year views with route-based period links, previous/next
    navigation and a period picker (tap the period title to jump to any period
    with entries);
  - mood-dot calendar (month grid or single week) and a year mood heatmap with
    weeks/months layouts;
  - mood counts with percentages, mood line chart and collapsible per-metric
    charts (yearly month labels, monthly mood averages, weekday averages);
  - per-check-in day strips / monthly activity bars, tag statistics with dates and
    activity bars, and a paginated history log loading 10 entries at a time.
- 🌗 **dark & light mode:** automatically adapts to your system preferences, with
  mobile-first lowercase styling and CSS-variable-driven palettes.
- 📱 **installable PWA:** offline-ready service worker, non-blocking update banner,
  initial full-page loader, route progress bar and smooth mobile-first page
  transitions.
- 💾 **portable data:** full JSON backup export/import, human-readable CSV export
  and Daylio CSV import (merges missing days only).
- 🔐 **private access:** lock the app behind a login on the full-stack deployment;
  the session stays on that device and keeps working offline after the first
  sign-in.
- 🔄 **optional self-hosted sync:** mirror all records to your own SQLite backend
  with last-write-wins merge, soft-delete tombstones, and automatic sync while the
  app is open; off unless enabled and configured in Settings.
- 🔒 **100% private:** free, no ads, no telemetry, zero tracking; everything is
  stored locally in your browser (IndexedDB) unless you enable sync to your own
  server.

## quick installation

requires Docker with the Compose plugin and `curl`. download the Compose file and environment template into a new
directory:

```bash
mkdir my_mood && cd my_mood
curl -fsSLO https://raw.githubusercontent.com/gleb-28/my_mood/main/docker-compose.yaml
curl -fsSLO https://raw.githubusercontent.com/gleb-28/my_mood/main/.env.example
cp .env.example .env
openssl rand -hex 16   # generate AUTH_TOKEN, paste into .env as AUTH_TOKEN
openssl rand -hex 16   # generate API_KEY, paste into .env as API_KEY (must differ)
docker compose pull
docker compose up -d
```

Docker Compose pulls the published images from GitHub Container Registry
(`ghcr.io/gleb-28/my_mood-backend` and `ghcr.io/gleb-28/my_mood-frontend`).
`IMAGE_TAG` in `.env` defaults to `latest`; pin a release such as `IMAGE_TAG=1.0.0`
for reproducible deployments. release images are published for `v*` tags by
`.github/workflows/release.yml`.

open <http://localhost:8877> and verify the API at
<http://localhost:8877/api/health> (`{"status":"ok"}`). the app opens on a login
screen: read your generated `AUTH_TOKEN` with `grep '^AUTH_TOKEN=' .env` and
enter it to unlock. `AUTH_TOKEN` is for app login (`/api/auth/verify`) and
`API_KEY` is for `/api/sync` — both are required and must be different. adjust
`FRONTEND_PORT`, `BACKEND_PORT`, `GIN_MODE`, `BACKEND_DATA_DIR` or `IMAGE_TAG`
in `.env` as needed. SQLite data is persisted in `./backend/data/my_mood.db`
relative to the Compose directory by default; stop the stack with
`docker compose down`.

frontend-only mode (no backend; serves the local-first PWA files only):

```bash
mkdir my_mood-frontend && cd my_mood-frontend
curl -fsSLO https://raw.githubusercontent.com/gleb-28/my_mood/main/docker-compose.frontend.yaml
docker compose -f docker-compose.frontend.yaml pull
docker compose -f docker-compose.frontend.yaml up -d
# open http://localhost:8877
```

this uses the `ghcr.io/gleb-28/my_mood-frontend-only` image, which disables auth
and replaces the sync controls with an unavailable placeholder, so no `.env`
tokens or backend are needed; `/api/*` returns `502`. create a `.env` next to
`docker-compose.frontend.yaml` only if you want to change `FRONTEND_PORT` or
`IMAGE_TAG`.

see [deploy/README.md](deploy/README.md) for Compose details, frontend-only VPS
deploy (`FRONTEND_ONLY=true`), and full-stack VPS deployment.

### enable sync (optional)

sync is off by default, requires the full-stack deployment, and uses its own
`API_KEY` (different from the `AUTH_TOKEN` used to sign in). **backend syncing is
recommended for self-hosting** so records are persisted in SQLite and stay
available across devices.

1. generate a strong sync token (run once):

   ```bash
   openssl rand -hex 16
   ```

2. paste it into the root `.env` as `API_KEY=...`, keeping `AUTH_TOKEN` set to
   a different value (see `.env.example`; the backend rejects equal tokens or a
   missing token).
3. start the full stack with `docker compose pull && docker compose up -d`
   (the Nginx frontend proxies `/api/*` to the backend inside the same origin).
4. open the app and sign in on the login screen with `AUTH_TOKEN` from `.env`
   (`grep '^AUTH_TOKEN=' .env`). the token is verified by the backend and cached
   on that device under `my_mood_auth_token`.
5. open **Settings** → **Sync**, paste `API_KEY` from `.env`
   (`grep '^API_KEY=' .env`) into **Sync API key**, keep **Server URL** at `/api`
   unless your deployment exposes the backend under a different proxy path, then
   toggle **Sync with server** on. sync sends its own `API_KEY`, not the login
   token.
6. the initial cycle runs immediately: local records are pushed, server records
   are pulled and merged, and the status/last-synced label updates. use **Sync
   now** to trigger a cycle manually.
7. repeat steps 4–6 on each device with the same backend URL, `AUTH_TOKEN` to
   sign in, and `API_KEY` for sync.

that completes setup. sync is not a periodic background job: changes made while
the app is closed sync on the next startup or manual cycle. see
[`docs/DATA.md`](docs/DATA.md#frontend-sync-client) for the sync protocol,
storage, merge/conflict, clear-marker, and retry details, and
[`frontend/README.md`](frontend/README.md#sync) for developer notes.

## local development

to develop or build from source, clone the whole repository and run the backend
and frontend separately. requires Go 1.27.5+ for the backend and Node.js 24+ with
npm 10+ for the frontend.

```bash
git clone https://github.com/gleb-28/my_mood.git
cd my_mood
cp .env.example .env
# edit .env and set strong, different AUTH_TOKEN and API_KEY values
# (generate each with: openssl rand -hex 16)
```

start the backend in one terminal (reads the root `.env` automatically):

```bash
cd backend
make run
# API: http://localhost:8080
```

start the frontend in another terminal:

```bash
cd frontend
npm ci
npm start
# app: http://localhost:4200
```

open <http://localhost:4200>; the dev server proxies `/api` to the backend at
`http://localhost:8080` via `frontend/proxy.conf.json`. sign in with the
`AUTH_TOKEN` from the root `.env`. see [frontend/README.md](frontend/README.md)
for frontend scripts and local Docker builds, and
[backend/README.md](backend/README.md) for backend configuration, checks and
Docker builds.

## documentation

development, build, configuration and deployment instructions live with each
part of the repository:

- [frontend/README.md](frontend/README.md) — angular PWA setup, scripts, dev `/api` proxy, Nginx and Docker image.
- [backend/README.md](backend/README.md) — Go/Gin/GORM API setup, `.env` configuration, checks, graceful shutdown and Docker image.
- [deploy/README.md](deploy/README.md) — Docker Compose full-stack run and VPS deployment via `deploy/deploy.sh`.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the app is structured, pages, data flow, styling.
- [docs/DATA.md](docs/DATA.md) — data model, IndexedDB schema, repositories, sync protocol, CSV/backup formats.
- [CHANGELOG.md](CHANGELOG.md) — release history.

## structure

```text
frontend/           # Angular 22 PWA (Node/npm project)
backend/            # Go API (Gin + GORM + SQLite)
deploy/             # Docker Compose/VPS deploy script, config and docs
docs/               # architecture and data documentation
screenshots/        # screenshots used in this README
logo.png                              # project logo used in this README
docker-compose.yaml                   # local/self-hosted full-stack compose file (GHCR images)
docker-compose.frontend.yaml          # frontend-only compose file using GHCR image (no backend)
.github/workflows/release.yml         # tag-triggered GHCR image build and GitHub release
```

## feedback

found a bug, have an idea, or just want to say hi? feel free to
[open an issue on GitHub](https://github.com/gleb-28/my_mood/issues) — bug
reports, feature requests and feedback are all welcome. contributions are
welcome too; see the per-part READMEs above for local setup and checks.

## support

if my_mood is useful to you, you can support development on Boosty:

[![support me on Boosty](https://img.shields.io/badge/Boosty-support%20me-F15F2C)](https://boosty.to/gleb28)

thank you! 💚

## license

[mit](LICENSE) © gleb-28

## tech

Angular 22 · standalone components · signals · IndexedDB (`idb`) · chartist ·
Angular CDK + service worker (PWA) · Go + Gin + GORM + SQLite.
