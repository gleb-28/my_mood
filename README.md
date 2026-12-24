# my_mood

**a mobile-first, local-first, privacy-first, minimalist yet visually rich analytics self-hosted mood tracking PWA**

my_mood is a private space to reflect on your day. log one mood a day, with optional custom scale metrics, check-ins, grouped tags and a note. review your history through a calendar, counts charts and a heatmap without ever worrying about data privacy.

**no accounts, no servers—your data stays 100% on your device.** (the optional self-hosted Go backend in `backend/` provides `/api/` scaffolding; the Angular PWA remains local-first in IndexedDB.)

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
- 🔒 **100% private:** zero tracking; everything is stored locally in your browser (IndexedDB).

## quick installation

Requires Docker with the Compose plugin. From the repository root:

```bash
git clone https://github.com/gleb-28/my_mood.git
cd my_mood
cp .env.example .env
docker compose up -d --build
```

Open <http://localhost:8877> and verify the API at
<http://localhost:8877/api/health> (`{"status":"ok"}`). Docker Compose reads
the root `.env` file (copy from `.env.example`); set a strong `API_KEY` for the
`/api/sync` endpoints and adjust `FRONTEND_PORT`, `BACKEND_PORT`, `GIN_MODE`,
or `BACKEND_DATA_DIR` there as needed. SQLite data is persisted in
`./backend/data/my_mood.db` by default; stop the stack with `docker compose down`.

Frontend-only mode (no backend; local-first PWA only):

```bash
docker compose -f docker-compose.frontend.yaml up -d --build
# open http://localhost:8877
```

For local development without Docker see [frontend/README.md](frontend/README.md)
and [backend/README.md](backend/README.md). See
[deploy/README.md](deploy/README.md) for Compose details, frontend-only VPS
deploy (`FRONTEND_ONLY=true`), and full-stack VPS deployment.

## documentation

Development, build, configuration and deployment instructions live with each
part of the repository:

- [frontend/README.md](frontend/README.md) — Angular PWA setup, scripts, dev `/api` proxy, Nginx and Docker image.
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
  check-ins, tag groups & tags; week-start day; human-readable CSV export; full JSON
  backup export / import; Daylio CSV import (adds missing days only); clear all data.
- **app shell** — bottom navigation (resets scroll to top on every tap), initial
  full-page loader, top route progress bar, in-app toast notifications, PWA update banner,
  automatic light/dark theming and lowercase mobile-first design.
