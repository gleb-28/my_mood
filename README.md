# my_mood

**a mobile-first, local-first, privacy-first, minimalist yet visually rich analytics self-hosted mood tracking PWA**

my_mood is a private space to reflect on your day. log one mood a day, with optional custom scale metrics, check-ins, grouped tags and a note. review your history through a calendar, counts charts and a heatmap without ever worrying about data privacy.

**no accounts, no cloud — your data stays on your device by default.** the optional self-hosted Go backend in `backend/` can sync records between your devices through a SQLite-backed API; the Angular PWA remains local-first in IndexedDB and sync is off by default.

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
- 🔐 **private access:** lock the app behind a login on the full-stack deployment; the session stays on that device and keeps working offline after the first sign-in.
- 🔄 **optional self-hosted sync:** mirror all records to your own SQLite backend with last-write-wins merge, soft-delete tombstones, and automatic background sync; off unless enabled and configured in Settings.
- 🔒 **100% private:** zero tracking; everything is stored locally in your browser (IndexedDB) unless you enable sync to your own server.

## quick installation

requires Docker with the Compose plugin. from the repository root:

```bash
git clone https://github.com/gleb-28/my_mood.git
cd my_mood
cp .env.example .env
openssl rand -hex 16   # generate AUTH_TOKEN, paste into .env as AUTH_TOKEN
openssl rand -hex 16   # generate API_KEY, paste into .env as API_KEY (must differ)
docker compose up -d --build
```

open <http://localhost:8877> and verify the API at
<http://localhost:8877/api/health> (`{"status":"ok"}`). the app opens on a login
screen: read your generated `AUTH_TOKEN` with `grep '^AUTH_TOKEN=' .env` and
enter it to unlock. docker Compose reads the root `.env` file (copy from
`.env.example`); `AUTH_TOKEN` is for app login (`/api/auth/verify`) and `API_KEY`
is for `/api/sync` — both are required and must be different. adjust
`FRONTEND_PORT`, `BACKEND_PORT`, `GIN_MODE`, or `BACKEND_DATA_DIR` there as
needed. SQLite data is persisted in `./backend/data/my_mood.db` by default; stop
the stack with `docker compose down`.

frontend-only mode (no backend; serves the local-first PWA files only):

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
# open http://localhost:8877
```

this build disables auth and replaces the sync controls with an unavailable
placeholder, so no `.env` tokens or backend are needed; `/api/*` returns `502`.

for local development without Docker see [frontend/README.md](frontend/README.md)
and [backend/README.md](backend/README.md). see
[deploy/README.md](deploy/README.md) for Compose details, frontend-only VPS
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
3. start the full stack with `docker compose up -d --build` (the Nginx frontend
   proxies `/api/*` to the backend inside the same origin).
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

the login token (`my_mood_auth_token`), server URL / sync settings including the
sync `API_KEY` (`my_mood_sync_config`), sync progress (server revision cursor +
server database epoch) and last-synced time (`my_mood_sync_state`) are stored only
in that device's `localStorage`, never in synced settings or backup files. clear
markers live in the device-local IndexedDB `syncState` store so they commit
atomically with local data. after the first online unlock the cached login token
lets the app open offline. sync runs automatically on app startup after hydration
while signed in, when sync is enabled or its server URL changes, and on manual
**Sync now** as full reconciliations; sign-in, browser `online`, and the 1-second
debounce after a local data change run incremental cycles (pull `rev > cursor`, push
only changed `dirty` records), so editing one entry does not transfer the whole
dataset. the server assigns revisions, so clock skew or older timestamps cannot make
incremental pulls miss changes, and the server epoch triggers a full re-sync after a
database reset. it is not a periodic background job, so changes made while the app is
closed sync on the next startup or manual cycle. turning sync off or signing out
aborts any in-flight request and leaves local data, server data, sync config, and
sync progress untouched; signing back in resumes sync when enabled. ordinary deletes
are kept as tombstones and conflicts resolve by newest `updatedAt` (deletes win ties);
**Clear all data** physically deletes all local and server rows and propagates a
global `clearedAt` marker so every synced device clears too, even when record ids
differ, and stale pushes from devices that missed the clear are rejected and retried.
**Restore backup** is also a global replacement: it clears local rows and advances
the clear marker, then uploads the restored dataset so it replaces server data and
survives earlier clears. restore preserves the Daylio `imported` flag, so entries
imported from Daylio still show `imported` after export/restore. both restore and
clear-all attempt an immediate sync when sync is enabled (see `docs/DATA.md` for the
exact merge, clear-marker, and sync-progress rules).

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
  (enable toggle, server URL, status/last-synced, Sync now — a placeholder in the
  frontend-only build); human-readable CSV export; full JSON backup export / import;
  Daylio CSV import (adds missing days only); clear all data.
- **app shell** — bottom navigation (resets scroll to top on every tap), initial
  full-page loader, top route progress bar, in-app toast notifications, PWA update banner,
  automatic light/dark theming and lowercase mobile-first design.
