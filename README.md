# my_mood

**a mobile-first, local-first, privacy-first, minimalist yet visually rich analytics self-hosted mood tracking PWA**

my_mood is a private space to reflect on your day. Log one mood a day — optionally with custom scale
metrics, check-ins, tags and a note — then review your history through a calendar, counts
and charts without ever worrying about data privacy.

**no accounts, no servers—your data stays 100% on your device.**

### ✨ Features

- 🌤 **Daily Mood Logging:** A simple, intuitive 1-5 scale with optional daily notes.
- 📊 **Custom Metrics:** Track specific scales like Stress, Energy, or Sleep quality.
- ✅ **Check-ins:** Simple Yes/No toggles to build and track daily routines.
- 🏷 **Grouped Tags:** Organize your days with custom, color-coded tag groups.
- 📅 **Visual History:** Review your progress with mood graphs, count and a clean calendar view.
- 🌗 **Dark & Light Mode:** Automatically adapts to your system preferences.
- 🔒 **100% Private:** Zero tracking. Everything is stored locally in your browser.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the app is structured, pages, data flow, styling.
- [docs/DATA.md](docs/DATA.md) — data model, IndexedDB schema, repositories, migrations, CSV/backup formats.

## Tech

Angular 21 · standalone components · signals · IndexedDB (`idb`) · chartist · Angular
Material + service worker (PWA).

## Development

```bash
npm install
npm start          # ng serve → http://localhost:4200
npm run build      # production build → dist/
npm run deploy     # ./deploy/deploy.sh
```

There is currently no test target configured for this project.

## Feature highlights

- **log** — 5-point mood scale, custom sliders, check-in toggles, tag pills, note.
- **history** — week / month / year switch; mood-dot calendar (month grid or single
  week) replaced by a year mood heatmap (weeks or months layout toggle) in year view,
  per-score counts, mood and collapsible metric charts (monthly labels in year view),
  average monthly mood bars, average daily mood by weekday bars, per-check-in day strips
  / monthly activity bars, tag statistics, entry list; tap the period title to jump to any
  period with entries.
- **app shell** — bottom navigation resets scroll to top on every tap; initial full-page
  loader and top route progress bar; non-blocking PWA update banner.
- **settings** — manage scale metrics / check-ins / tag groups & tags, week-start day,
  human-readable CSV export, JSON backup import / export, Daylio CSV import (adds missing
  days only), clear all data.
