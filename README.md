# my_mood

**a mobile-first, local-first, privacy-first, minimalist yet visually rich analytics self-hosted mood tracking PWA**

my_mood is a private space to reflect on your day. log one mood a day, with optional custom scale metrics, check-ins, grouped tags and a note. review your history through a calendar, counts charts and a heatmap without ever worrying about data privacy.

**no accounts, no servers—your data stays 100% on your device.**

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

## documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the app is structured, pages, data flow, styling.
- [docs/DATA.md](docs/DATA.md) — data model, IndexedDB schema, repositories, schema history, CSV/backup formats.

## tech

Angular 21 · standalone components · signals · IndexedDB (`idb`) · chartist · Angular
Material + service worker (PWA).

## docker compose

the repo includes a multi-stage `Dockerfile` (Node build → nginx) and `docker-compose.yaml`,
which serves the production PWA on host port **8877**.

```bash
docker compose up -d --build   # build image and start container
# open http://localhost:8877

docker compose logs -f frontend # follow logs
docker compose down             # stop and remove container
```

the compose service includes a health check on `http://127.0.0.1/` and restarts with
`unless-stopped`. To deploy to a VPS, copy `deploy/deploy.env.example` to
`deploy/deploy.env`, fill in `VPS_USER`, `VPS_HOST` and `VPS_PATH`, then run:

```bash
./deploy/deploy.sh
```

or

```bash
npm run deploy
```

this syncs the project over SSH and runs `docker compose up -d --build` on the server.

## development

```bash
npm install
npm start          # ng serve → http://localhost:4200
npm run build      # production build → dist/
npm run deploy     # ./deploy/deploy.sh
```

there is currently no test target configured for this project.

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
