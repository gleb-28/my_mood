# my_mood

**a mobile-first, local-first, privacy-first, minimalist yet visually rich analytics self-hosted mood tracking PWA**

my_mood is a private space to reflect on your day. log one mood a day, with optional custom scale metrics, check-ins, grouped tags and a note. review your history through a calendar, counts charts and a heatmap without ever worrying about data privacy.

**no accounts, no cloud — your data stays on your device by default.** the optional self-hosted Go backend in `backend/` can sync records between your devices through a token-protected `/api/sync` API backed by SQLite; the Angular PWA remains local-first in IndexedDB and sync is off by default.

### features

- 🌤 **daily mood logging:** log one 1–5 mood per day with optional custom metrics, check-ins, tags and a note; edit today's entry or tap any past calendar day to view, create, edit or delete that day's entry.
- 📊 **custom metrics:** built-in "stress" and "energy" presets plus custom scale metrics with configurable range, icons or emoji, and colors.
- ✅ **check-ins:** simple yes/no toggles to build and track daily routines.
- 🏷 **grouped tags:** organize your days with custom, color-coded tag groups.
- 📅 **visual history:**
  - week / month / year views with previous/next navigation and a period picker (tap the period title to jump to any period with entries);
  - mood-dot calendar (month grid or single week) and a year mood heatmap with weeks/months layouts;
  - mood counts with percentages, mood line chart and collapsible per-metric charts (yearly month labels, monthly mood averages, weekday averages);
  - per-check-in day strips / monthly activity bars, tag statistics with dates and activity bars, and a paginated history log.
- 🌗 **dark & light mode:** automatically adapts to your system preferences.
- 📱 **installable PWA:** offline-ready service worker, non-blocking update banner, initial full-page loader, route progress bar and smooth mobile-first page transitions.
- 💾 **portable data:** full JSON backup export/import, human-readable CSV export and Daylio CSV import (merges missing days only).
- 🔄 **optional self-hosted sync:** mirror all records to your own SQLite backend with last-write-wins merge, soft-delete tombstones, device-local API key and automatic background sync; off unless enabled.
- 🔒 **100% private:** zero tracking; everything is stored locally in your browser (IndexedDB) unless you enable sync to your own server.

## quick installation

requires Docker with the Compose plugin. from the repository root:

```bash
git clone https://github.com/gleb-28/my_mood.git
cd my_mood
./scripts/create-env.sh
docker compose up -d --build
```

`scripts/create-env.sh` copies `.env.example` to `.env` and generates a strong
random `API_KEY` for `/api/sync` (an existing `.env` is left untouched). open
<http://localhost:8877> and verify the API at
<http://localhost:8877/api/health> (`{"status":"ok"}`). edit the root `.env` to
adjust `FRONTEND_PORT`, `BACKEND_PORT`, `GIN_MODE`, `BACKEND_DATA_DIR`, or rotate
`API_KEY` there as needed. SQLite data is persisted in
`./backend/data/my_mood.db` by default; stop the stack with `docker compose down`.

frontend-only mode (no backend; local-first PWA only):

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
# open http://localhost:8877
```

for local development without Docker see [frontend/README.md](frontend/README.md)
and [backend/README.md](backend/README.md). see
[deploy/README.md](deploy/README.md) for Compose details, frontend-only VPS
deploy (`FRONTEND_ONLY=true`), and full-stack VPS deployment.

### enable sync (optional)

sync is off by default and works only with the full-stack deployment (it needs
the Go backend; frontend-only mode stays local).

1. `scripts/create-env.sh` already generated a random `API_KEY` in the root
   `.env` (if you copied `.env.example` manually instead, replace the
   `change-me` placeholder with a secret such as `openssl rand -hex 32`).
2. start the full stack with `docker compose up -d --build` (the Nginx frontend
   proxies `/api/*` to the backend inside the same origin).
3. open the app → **Settings** → **Sync**. enter the `API_KEY` from `.env`
   (`grep '^API_KEY=' .env`), keep **Server URL** at `/api` unless your
   deployment exposes the backend under a different proxy path, then toggle
   **Sync with server** on.
4. the initial cycle runs immediately: local records are pushed, server records
   are pulled and merged, and the status/last-synced label updates. use **Sync
   now** to trigger a cycle manually.
5. repeat steps 3–4 on each device with the same backend URL and `API_KEY`.

the API key, server URL, sync progress (the timestamp sync last pulled from the
server) and last-synced time are stored only in that device's `localStorage`
(`my_mood_sync_config` / `my_mood_sync_state`), never in synced settings or
backup files. sync also runs automatically on app startup,
when sync is enabled or its credentials change, when the browser comes back
online, and 1 second after local data changes. it is not a periodic background
job, so changes made while the app is closed sync on the next startup or manual
cycle. turning sync off aborts any in-flight request and leaves local data,
server data and sync progress untouched. deletes are kept as tombstones and
conflicts resolve by newest `updatedAt` (see `docs/DATA.md` for the exact merge
and sync-progress rules).

## feedback

found a bug, have an idea, or just want to say hi? feel free to
[open an issue on GitHub](https://github.com/gleb-28/my_mood/issues) — bug reports,
feature requests and feedback are all welcome.

## documentation

development, build, configuration and deployment instructions live with each
part of the repository:

- [frontend/README.md](frontend/README.md) — angular PWA setup, scripts, dev `/api` proxy, Nginx and Docker image.
- [backend/README.md](backend/README.md) — Go/Gin/GORM API setup, `.env` configuration, checks, graceful shutdown and Docker image.
- [deploy/README.md](deploy/README.md) — Docker Compose full-stack run and VPS deployment via `deploy/deploy.sh`.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the app is structured, pages, data flow, styling.
- [docs/DATA.md](docs/DATA.md) — data model, IndexedDB schema, repositories, schema history, CSV/backup formats.

## structure

```text
frontend/   # Angular 21 PWA (Node/npm project)
backend/    # Go API (Gin + GORM + SQLite)
deploy/     # Docker Compose/VPS deploy script, config and docs
scripts/    # repository helper scripts (create-env.sh)
docs/       # architecture and data documentation
docker-compose.yaml  # local/self-hosted full-stack compose file
```

## tech

Angular 21 · standalone components · signals · IndexedDB (`idb`) · chartist ·
Angular CDK + service worker (PWA) · Go + Gin + GORM + SQLite.

## feature highlights

- **log** — 5-point mood scale, custom scale-metric sliders, check-in toggles, tag pills
  grouped by tag group, note textarea; one entry per calendar day; today's entry can be
  viewed/edited, and past calendar days open a day-entry modal.
- **history** — week / month / year switch with route-based period links; smart sticky
  period bar with prev/next and a period picker (tap the title to jump to periods with
  entries, plus the currently viewed period); mood-dot calendar (month grid or single
  week) replaced by a year mood heatmap (weeks or months layout toggle) in year view;
  per-score counts with percentages; mood and collapsible metric charts (monthly labels
  in year view); average monthly mood bars; average daily mood by weekday bars;
  per-check-in day strips / monthly activity bars; tag statistics with dates / activity
  bars; entry log paginated 10 at a time with lazy loading.
- **settings** — manage scale metrics (presets and custom ranges/icons/colors),
  check-ins, tag groups & tags; week-start day; optional device-local sync controls
  (enable toggle, API key, server URL, status/last-synced, Sync now); human-readable
  CSV export; full JSON backup export / import; Daylio CSV import (adds missing days
  only); clear all data.
- **app shell** — bottom navigation (resets scroll to top on every tap), initial
  full-page loader, top route progress bar, in-app toast notifications, PWA update banner,
  automatic light/dark theming and lowercase mobile-first design.
