# my_mood architecture & data guide

my_mood is a **local-first** mood tracking PWA (Progressive Web App) with an
optional self-hosted Go backend. it lets you log one mood entry per day, optionally
enriched with custom scale metrics, check-ins, tags and a free-text note, then
review your history through a calendar, counts and charts.

all user data lives on the device in **IndexedDB**; the app works without any
server. data can be exported/imported as a full JSON backup, all entries can be
exported as a human-readable CSV, and Daylio CSV exports can be merged in. the
Go backend in [`../backend/`](../backend/README.md) exposes `/api/health`,
`/api/auth/verify` (protected by `AUTH_TOKEN`) and `/api/sync` (protected by a
separate `API_KEY`) APIs backed by SQLite; the Angular client stays local-first,
unlocks behind a single-token login verified by the backend and cached on the
device, and runs an optional background sync client with the configured sync
`API_KEY` when enabled. **backend syncing is recommended for self-hosting** so
records are backed up in SQLite and shared across devices.

> **design note:** all UI copy is rendered **lowercase** by design. the global
> stylesheet (`src/styles/styles.scss`) sets `text-transform: lowercase` on
> `html, body`, so the casing written in templates does not matter visually.
> section titles are the only exception that are forced to uppercase.

## tech stack

| concern     | choice                                                                       |
| ----------- | ---------------------------------------------------------------------------- |
| Framework   | Angular 22 (standalone components, signals)                                  |
| Routing     | `@angular/router`, lazy `loadComponent` per page                             |
| State       | Angular **signals** inside `providedIn: 'root'` state services               |
| Persistence | **IndexedDB** via [`idb`](https://github.com/jakearchibald/idb)              |
| Charts      | `chartist` (mood line + per-metric line graphs)                              |
| UI assets   | Angular CDK Dialog, Material Icons, Lato font (self-hosted)                  |
| Modals      | `@angular/cdk/dialog` wrapped by the dumb `<app-modal>` component            |
| PWA         | Angular Service Worker (`@angular/service-worker`)                           |
| Styling     | SCSS with CSS custom properties (auto light/dark via `prefers-color-scheme`) |
| Backend     | Go 1.27 + Gin + GORM + pure-Go SQLite (optional, `backend/`)                 |

## repository layout

```text
frontend/    # angular 22 PWA (Node/npm project, wrangler.toml for Cloudflare Workers static assets)
backend/     # go API (Gin + GORM + SQLite, no CGO)
deploy/      # docker Compose/VPS deploy script, config and docs
docs/        # architecture and data documentation
screenshots/ # README screenshots
.github/workflows/ci.yml      # backend/frontend checks and builds
.github/workflows/release.yml # tag-triggered GHCR images and GitHub release
docker-compose.yaml          # full-stack compose file (GHCR images)
docker-compose.frontend-only.yaml # frontend-only compose file (GHCR image, no backend)
```

## application shell & navigation

- `main.ts` bootstraps the standalone `App` component with `appConfig`.
- `app.config.ts` wires the router (`withViewTransitions()`), the service worker
  (enabled in production, `registerWhenStable:30000`) and global error listeners.
- `App` (`app.ts`) is a minimal root: its `app.html` renders only the
  `<router-outlet>` and the PWA update banner. `pwaUpdate.init()` runs at startup:
  it checks for a new service worker every 2 minutes, shows the reload banner on
  `VERSION_READY`, and shows a one-time post-update toast after reloading into a
  new build (tracked through localStorage pending/last-seen version markers, with
  a fallback for builds that predate version tracking).
- the login page (`features/auth/login`) is a full-screen route outside the app
  shell and uses `favicon.ico` as its logo. no bottom nav is rendered there because
  the authenticated shell has not been loaded.
- `AppShellComponent` (`app-shell.component.ts`) is the authenticated shell,
  lazy-loaded behind `authGuard`. `app-shell.component.html` renders the top route
  progress bar, the scrollable `.content-area` with `<router-outlet>`, the bottom
  navigation bar and the initial page-loader overlay. its `ngOnInit()` calls
  `AppLoadingService.initialize()`.
- `AppLoadingService` (`core/services/app-loading.service.ts`) loads every feature
  state from IndexedDB in parallel so the whole app hydrates once, owns app-level
  loading state (the initial full-page loader, shown for at least 300 ms, and the
  top route progress bar, shown for at least 350 ms, muted while the initial loader
  is active), and kicks off a background `SyncService.syncNow()` after local
  hydration (a no-op when sync is disabled, signed out, or missing its API key).

### routes (`app.routes.ts`)

| path                    | component                    | purpose                                                                       |
| ----------------------- | ---------------------------- | ----------------------------------------------------------------------------- |
| `login`                 | `LoginComponent`             | token login gate (`guestGuard`; verifies `AUTH_TOKEN` via `/api/auth/verify`) |
| `''`                    | `AppShellComponent`          | authenticated shell (`authGuard`); children below                             |
| `''` (child)            | → redirect                   | redirects to `log`                                                            |
| `log`                   | `LogComponent`               | log / edit **today's** mood (lazy child of guarded shell)                     |
| `history`               | lazy `HISTORY_ROUTES`        | lazy history route group + shell (`history.component.ts`)                     |
| `history/week`          | redirect guard               | redirects to the current week (`/history/week/YYYY-MM-DD`)                    |
| `history/week/:period`  | `HistoryPeriodViewComponent` | week subpage (lazy)                                                           |
| `history/month`         | redirect guard               | redirects to the current month (`/history/month/YYYY-MM`)                     |
| `history/month/:period` | `HistoryPeriodViewComponent` | month subpage (lazy) — default child                                          |
| `history/year`          | redirect guard               | redirects to the current year (`/history/year/YYYY`)                          |
| `history/year/:period`  | `YearViewComponent`          | year subpage (lazy): mood heatmap, yearly graphs, monthly bars                |
| `settings`              | `SettingsComponent`          | manage metrics, check-ins, tags, app settings, export/import                  |
| `**`                    | → redirect                   | fallback to `log`                                                             |

the shell is gated by `authGuard` (`core/guards/auth.guard.ts`), which redirects
unauthenticated visits to `/login` with a `returnUrl`; `guestGuard` keeps
authenticated users away from `/login`. the shell, every feature page, and the
history route group (`features/history/history.routes.ts`) are lazy-loaded, so the
client only fetches Angular/main/auth/login chunks before login and never downloads
log/history/settings/sync chunks until authenticated navigation. the bottom nav
(`shared/ui/bottom-nav`) links between pages and resets the `.content-area` scroll
position to the top on every tap.

in the frontend-only build (`environment.frontend-only.ts`), `authEnabled` is
`false`: there is no login gate or sign-out control, guards allow the shell through
immediately, and `/login` redirects to `/log`. `syncEnabled` is also `false`, so
`SyncService` is a no-op and Settings shows an unavailable placeholder instead of
sync controls.

## frontend directory structure

```text
src/app/
├── app.ts / app.html           # minimal root shell: router-outlet + PWA update banner
├── app-shell.component.*       # lazy authenticated shell: nav, content area, loader/progress
├── core/                       # cross-cutting infrastructure (no feature UI)
│   ├── app-version.ts          # shared APP_VERSION shown in Settings and update toasts
│   ├── data/
│   │   ├── idb.ts              # THE single IndexedDB connection + schema
│   │   ├── sync.models.ts      # shared SyncMeta + stamp/normalize helpers
│   │   ├── sync.payload.ts     # /api/sync payload type + validation
│   │   └── sync.repository.ts  # snapshot/dirty push, LWW merge, clear markers + physical clear
│   ├── guards/
│   │   └── auth.guard.ts       # authGuard for app routes + guestGuard for /login
│   ├── helpers/
│   │   └── random-uuid.polyfill.ts  # lazy crypto.randomUUID() polyfill for plain HTTP
│   └── services/
│       ├── app-loading.service.ts     # startup hydration + page loader / route progress
│       ├── auth.service.ts            # AUTH_TOKEN login, /api/auth/verify, cached token
│       ├── local-storage.service.ts   # typed JSON wrapper around localStorage
│       ├── notification.service.ts    # transient toasts (lightweight DOM toasts)
│       ├── pwa-update.service.ts      # service-worker update prompts + post-update toast
│       ├── sync-trigger.service.ts    # repository-write signal for debounced pushes
│       └── sync.service.ts            # optional /api/sync pull/merge/push client
│
├── features/                   # one folder per feature; each owns its data layer AND its UI
│   ├── auth/                    # login screen (AUTH_TOKEN entry, favicon logo) for the app gate
│   ├── moods/                   # mood entries (the core records)
│   │   ├── data/                # models, repository, state, MoodEntryForm
│   │   ├── log/                 # "log today" page (LogComponent)
│   │   ├── day-entry-modal/     # create/edit/delete a specific day's entry
│   │   ├── mood-entry-fields/   # shared mood entry form fields (MoodEntryFieldsComponent)
│   │   └── mood-graph/          # mood-colored line chart (month / week / year series)
│   ├── scale-metrics/           # scale-metric definitions (sliders)
│   │   ├── data/                # models, repository, state, ScaleMetricForm
│   │   ├── manage-scale-metrics/  # settings UI for scale metrics
│   │   └── scale-metric-graph/    # per-scale-metric line chart
│   ├── check-ins/               # check-in definitions (toggles)
│   │   ├── data/                # models, repository, state, CheckInForm
│   │   ├── manage-check-ins/    # settings UI for check-ins
│   │   └── check-in-map-list/   # day strip per check-in (month / week range)
│   ├── tags/                    # tag groups + tags
│   │   ├── data/                # models, repository, state, TagForm/TagGroupForm
│   │   ├── manage-tags/         # settings UI for tags
│   │   └── tag-group-stats/     # tag usage stats (+ tag-stats-card)
│   ├── history/                 # history PAGE + page-level derivation
│   │   ├── history.routes.ts    # lazy history route group + child routes
│   │   ├── components/          # reusable history blocks (mood-calendar, mood-heatmap, …)
│   │   ├── pages/               # lazy period-view (week / month) + year-view
│   │   ├── pipes/               # historyRange pipe
│   │   └── data/                # history.models, history.state, history.stats, route utils
│   └── settings/                # settings PAGE + app settings + backup
│       └── data/                # app-settings (models/repo/state), backup (models/service/repository)
│
└── shared/                     # reusable, feature-agnostic pieces
    ├── ui/                     # dumb presentational components (no state/services)
    │   ├── accordion/          # collapsible section (app-accordion)
    │   ├── toggle/             # iOS-style switch (app-toggle)
    │   ├── modal/              # dumb modal wrapper around CDK Dialog (app-modal)
    │   ├── card/               # MoodEntryCardComponent (size s | m)
    │   ├── range-picker/       # native range slider bound to a ScaleMetric
    │   ├── confirm-dialog/     # confirmation prompt built on CDK ModalComponent
    │   ├── segmented-toggle/   # segmented option toggle (range / week start)
    │   ├── page-loader/        # initial full-page loading animation
    │   ├── spinner/            # inline loading spinner
    │   ├── pwa-update-banner/  # update prompt banner
    │   └── bottom-nav/         # primary navigation
    ├── directives/             # textarea-auto-resize, load-on-viewport
    ├── helpers/                # date.helpers.ts (all date math lives here)
    ├── pipes/                  # logged-at pipe
    └── services/               # dialog.service.ts (confirm prompt service)
```

service and component constants live in sibling `<name>.constants.ts` modules
(for example `mood-graph.constants.ts`, `sync.constants.ts`); shared feature
domain constants such as `MOOD_SCALE` and `MOOD_SCORES` live in `*.models.ts`.
components and services import these values instead of declaring constants inline.

`src/environments/environment.ts` and `src/environments/environment.frontend-only.ts`
define build-time `authEnabled` and `syncEnabled` flags; Angular's `frontend-only`
configuration swaps the file during build.

### path aliases (short imports)

defined in `frontend/tsconfig.json` (`compilerOptions.paths`):

| alias         | points to            |
| ------------- | -------------------- |
| `@core/*`     | `src/app/core/*`     |
| `@features/*` | `src/app/features/*` |
| `@shared/*`   | `src/app/shared/*`   |

cross-folder imports use these (e.g. `import { MoodState } from '@features/moods/data/mood.state'`). same-folder imports keep `./`. dynamic `import()` in routes uses the alias too (`import('@features/moods/log/log.component')`).

### ui components are dumb (`shared/ui`)

every component under `shared/ui` is **presentation-only**: it receives all data through
`input()`s and emits intent through `output()`s. none inject feature states,
repositories, or services. the one plumbing exception is `ModalComponent`
(Angular CDK's `Dialog`). `ConfirmDialogComponent` is mounted by `DialogService` and
renders its prompt through `ModalComponent`.

- `ModalComponent` (`shared/ui/modal`, `<app-modal>`) is the single modal shell for the app.
  it owns no state: `[open]` controls visibility, `(closed)` fires on backdrop click / ESC,
  `[title]` renders an optional heading, `size` picks `default` (400px card) or `wide`
  (80dvw, scrollable — used by the day-entry modal), and the body is projected via
  `<ng-content>`. the form state lives in the feature's `*-form.ts` controller; the modal
  only mirrors it (`[open]="form.isOpen()" (closed)="form.close()"`).
  used by `manage-check-ins`, `manage-scale-metrics`, `manage-tags` (group + tag modals)
  and `day-entry-modal`.
- `MoodEntryCardComponent` takes `entry` plus **already-resolved** display data
  (`scaleMetrics`, `checkIns`, `tags`) from its parent — it never reads the stores
  itself and owns no edit/delete button markup or state. parents resolve via
  `scaleMetricsState.resolve(...)`, `checkInsState.resolve(...)`,
  `tagsState.resolve(...)`, render their own labels (such as "Today's Mood"), and pass
  any edit/delete button as an `actionButton` `<ng-template>`; the card only positions
  that action slot.
- feature pages own the data access and pass it down; styling for UI components lives
  in each component's own `.scss` (not the global stylesheet).

### the `feature/data` convention

each feature folder that owns persisted data contains a `data/` subfolder with the
same shape:

| file                      | responsibility                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| `<feature>.models.ts`     | TypeScript interfaces + constants (colors, presets) for that feature. **No** storage code.             |
| `<feature>.repository.ts` | Thin idb access — CRUD for the feature's store(s). Injectable.                                         |
| `<feature>.state.ts`      | Angular signals state, exposes `readonly` signals + `async` mutation methods. Injected by components.  |
| `<feature>-form.ts`       | Optional: reusable form controller (signals + validation + save). E.g. `MoodEntryForm`.                |
| `<feature>.stats.ts`      | Optional: pure derived-data helpers (e.g. `history.stats.ts`: calendar grid, chart series, tag stats). |

this keeps **storage concerns** (`repository`) separate from **in-memory reactive
state** (`state`), **form/business logic** (`*-form.ts`), **derived-data math**
(`*.stats.ts`), and from **type definitions** (`models`). components stay presentation-
only: they bind to signals and call controller methods. features never read each
other's repositories — they depend on other _states_ only when they need to join data.

shared form controller `MoodEntryForm` (`features/moods/data/mood-entry-form.ts`) is
used by both the Log page and the day-entry modal, removing duplicated selection logic;
`MoodEntryFieldsComponent` (`features/moods/mood-entry-fields/`) renders their shared
mood-scale, scale-metric, check-in, tag and note fields.
`HistoryState` (`features/history/data/history.state.ts`) owns the History page's
period/calendar/counts state; pure series/calendar/tag-stat functions live in
`history.stats.ts` and are reused by the graph components and tag stats.

## data flow

```text
Component
   │ inject
   ▼
State  (signals; providedIn: 'root')
   │ calls
   ▼
Repository (idb CRUD)
   │ getStore()
   ▼
core/data/idb.ts  ──getDB()──▶  IndexedDB ("my_mood")
```

1. **startup** — `AppLoadingService.initialize()` calls `load()` on every state service in
   parallel while the initial page loader is shown. each state asks its repository for
   records and writes them into a `signal`.
2. **UI reads** — components read state signals directly (or `computed` values derived
   from them). the UI updates automatically when signals change.
3. **mutations** — a component calls an `async` method on the state (e.g.
   `moodState.saveEntryForDate(...)`). the state persists via the repository, then
   updates its signal with the stamped record returned by the repository. repositories
   notify `SyncTriggerService` after commits, which schedules a debounced `SyncService`
   push when sync is enabled.
4. **joins** — a mood entry stores only **values/ids**. to display them, components ask
   the owning state to _resolve_ them: `scaleMetricsState.resolve(entry.scaleMetrics)`
   and `checkInsState.resolve(entry.checkIns)` return the value(s) enriched with the
   current label/icon/color from settings. if a definition was deleted, it is silently
   dropped from display.

see [`DATA.md`](./DATA.md) for the exact schema, records and relationships.

## pages in detail

### log (`features/moods/log`)

- shows **today's** entry if it exists (icon, scale, time logged, metrics, check-ins,
  tags, note) with an **edit** toggle.
- form: 5-point mood scale → optional scale-metric sliders (`RangePickerComponent`) →
  check-in toggle pills → tag pills grouped by tag group → note textarea.
- saving updates today's entry if one exists, otherwise creates one. only **one entry
  per calendar day** is allowed (enforced by matching on the day's start timestamp).

### history (`features/history`)

> the widgets this page composes live with the feature they belong to: `DayEntryModalComponent`
> and `MoodGraphComponent` under `features/moods/`, `ScaleMetricGraphComponent` under
> `features/scale-metrics/`, `CheckInMapList` under `features/check-ins/`, and
> `TagGroupStatsComponent` under `features/tags/`. `history/` holds the page shell, the
> reusable history sub-components in `history/components/`, its lazy subpages in
> `history/pages/` (`period-view` shared by week and month; `year-view` for year), its
> `historyRange` pipe in `history/pipes/`, and its page-level `data/` (models,
> `HistoryState`, stats helpers).

- **subroutes + lazy loading** — `history` is a shell route with lazy children `week`,
  `month` (default; `''` redirects here) and `year`, each with a dynamic `:period` param
  (`/history/week/YYYY-MM-DD`, `/history/month/YYYY-MM`, `/history/year/YYYY`). short
  paths (`/history/week`, `/history/month`, `/history/year`) redirect to the current
  period through `historyPeriodRedirectGuard`. week and month share
  `HistoryPeriodViewComponent` (`pages/period-view`), while year renders
  `YearViewComponent` (`pages/year-view`). the subpage toggle
  (`SegmentedToggleComponent` with `link` options) links to the **current** period of
  each range (`currentPeriodDate`), so pressing week / month / year always lands on
  today's week / month / year; deep links still work.
  when the viewed period is not today's, the active range segment switches to the
  secondary (outlined) style (`SegmentedToggleComponent.activeVariant`), hinting that
  pressing it returns to the current period.
  `HistoryState.range` is derived from the router URL and `rangeLabel` gives the period
  title (`"December 2026"` / `"2026"` / `"Dec 14 – 20, 2026"`); `PeriodNavComponent` moves
  by one period of the active range. tapping the period title opens `PeriodPickerComponent`
  (CDK modal) listing every period of the active range that has entries plus the currently
  viewed period (even if empty), with the active option centered and focused; selecting one
  navigates to that period. `historyRange` pipe exposes the range noun to templates.
- **period view** (`pages/period-view`) composes the dumb blocks below; range-specific
  behaviour is centralized in `HistoryState` / `history.stats.ts` (calendar cells, entry
  filtering, graph series, check-in days) and passed down via a `range` input:
  - **mood calendar** (`MoodCalendarComponent`, `components/mood-calendar`) — weekday header
    - day cells; each day shows a mood dot colored by score. renders the full month grid for
      month or a single Monday–Sunday week for week. future days are not clickable.
  - **clicking a past day** opens `DayEntryModalComponent` to view / create / edit / delete
    that day's entry.
  - **mood count** (`MoodCountsComponent`) — bar per score with counts and percentages.
  - **graphs** (`HistoryGraphsComponent`) — `MoodGraphComponent` (chartist line) plus one
    collapsible `ScaleMetricGraphComponent` per active metric; expanded/collapsed state in
    `localStorage`. mood graph dots use each entry's mood color (`--mood-*`), and the line
    and area use a matching horizontal SVG gradient that is rebuilt on chart re-render and
    removed on teardown. week graphs always keep all seven day slots with day-number labels;
    month graphs trim to days with data.
  - **check-ins** (`HistoryCheckInsComponent`) — `CheckInMapList` per check-in; completed-day
    strip labels follow the active range.
  - **tags** (`HistoryTagsComponent`) — `TagGroupStatsComponent` per tag group.
  - **log** (`HistoryLogComponent`) — entries newest first with resolved chips and notes;
    lazy-loaded in pages of 10 via `appLoadOnViewport` + `app-spinner`.
- **year view** (`pages/year-view`) — replaces the month calendar with `MoodHeatmapComponent`
  (GitHub-style weeks × weekdays grid colored by mood, month labels, today outline, click
  to open the day modal). a toggle switches the heatmap to a vertical layout (columns =
  months, rows = dates 1–31); the choice persists in `localStorage`. `HistoryGraphsComponent`
  switches the mood and scale-metric line graphs to the full year (month names on the
  x-axis) and inserts two bar graphs after the mood graph: `MonthlyMoodBarGraphComponent`
  (average monthly mood, 12 bars) and `WeekdayMoodBarGraphComponent` (average daily mood
  per weekday, 7 bars). year check-ins and tags swap their day strips for
  `MonthlyActivityBarGraphComponent` (counts per month Jan–Dec).

### settings (`features/settings`)

> the management panels live with their features: `ManageScaleMetricsComponent` in
> `features/scale-metrics/`, `ManageCheckInsComponent` in `features/check-ins/`, and
> `ManageTagsComponent` in `features/tags/`. `settings/` holds the page component, the
> singleton app settings, and the backup service.

- `ManageScaleMetricsComponent` — toggle built-in presets (Stress, Energy) and add/edit/delete
  custom scale metrics (label, min/max, material icon or emoji, color).
- `ManageCheckInsComponent` — add/edit/delete check-in toggles.
- `ManageTagsComponent` — manage tag groups (label/color/order) and tags inside them.
- **general** — week start day (Sunday/Monday), persisted as a singleton document.
- **about** — shows the shared in-app version (`APP_VERSION`) and total entry count, plus
  the privacy note and source link.
- **sync** — device-local sync controls backed by `SyncService`: enable/disable toggle
  (requires a sync API key), password **Sync API key** field (the root `.env`
  `API_KEY`, separate from the login `AUTH_TOKEN`), server API base URL (default
  `/api`), status/error with last-synced time, and a `sync now` button while enabled.
  config `{ enabled, apiKey, apiBaseUrl }` is saved in `localStorage` on blur/toggle,
  never in synced settings or backups. in the frontend-only build this section is
  replaced by an unavailable placeholder.
- **open source** — in the About section under the privacy note; links to the
  GitHub repository for bug reports, feature requests, and feedback.
- **sign out** — in the About section of the full-stack build; clears the
  device-local auth token, aborts any in-flight sync, and returns to `/login`, keeping
  local data and sync config. hidden in the frontend-only build.
- **export data** — human-readable **CSV export** of all mood entries: `BackupService.
exportCsvToFile()` builds the file via `features/settings/data/export-csv.ts`
  (`buildEntriesCsv`) and downloads `my_mood-entries-YYYY-MM-DD.csv`. one row per entry
  (oldest → newest), columns: `Date`, `Weekday`, `Logged At` (date + time), `Mood` (label),
  `Note`, one column per configured scale metric (`value/max`, e.g. `4/10`), one per
  check-in (`yes`/`no`), and `Tags` (`group: #tag` space-separated).
  ids/colors/icons are never written — only labels — so it opens cleanly in a spreadsheet.
- **backup** — full-backup JSON **export** / **import** (entries + all settings: scale
  metrics, check-ins, tags, app settings), **import from Daylio** (CSV merge — only missing
  days are added, existing days are kept; Daylio activities become tags in the
  `activities` group, scales become scale metrics — `Stress`/`Energy` map to the built-in
  presets, others create custom trackers; entries added by the Daylio importer are the
  only ones flagged `imported`), and **clear all** (entries + reset settings). backup
  restore is a global replacement: it physically clears all six local data stores,
  advances the global clear marker, and stamps every restored record as a fresh active
  write strictly after that marker so the restored data replaces server rows (including
  unknown ids/tombstones), survives earlier server clears, and is pulled by other
  devices on their next sync. it preserves the Daylio-only `imported` flag, so entries
  imported from Daylio keep showing `imported` after export/restore. clear-all
  physically deletes every record from all six IndexedDB stores and advances a marker
  strictly past any known marker in the IndexedDB `syncState` store in one transaction;
  an immediate full sync is attempted when enabled, and the next push sends the global
  `clearedAt` marker so the backend physically deletes every stored row and rejects
  stale pushes (clients that have not seen the marker). other devices pull the marker
  and physically clear their local stores before applying post-clear records. backup
  restore and clear-all run in a single cross-store IndexedDB transaction
  (`BackupRepository`), so failures leave existing data untouched; Daylio import
  batches new tag/group and metric writes through `TagsState.addMany()` /
  `ScaleMetricsState.addMany()`.
  business logic lives in `features/settings/data/backup.service.ts` (`BackupService`) and
  `features/settings/data/daylio-import.ts`; the component only handles confirm dialogs and
  feedback.

## backend & sync api

the optional Go backend lives in [`../backend/`](../backend/README.md):

```text
backend/
  cmd/api/              # entry point + HTTP server + graceful shutdown
  internal/config/      # env/.env configuration
  internal/database/    # SQLite/GORM setup, pragmas and migrations
  internal/handlers/    # health and sync handlers
  internal/logging/     # unified info/debug log formatting
  internal/middleware/  # Bearer token auth
  internal/models/      # sync payload and record structs
  internal/repository/  # LWW sync persistence and queries
  internal/router/      # Gin route registration
```

- **runtime** — Go 1.27, Gin, GORM and pure-Go SQLite
  ([`github.com/glebarez/sqlite`](https://github.com/glebarez/sqlite), no CGO). it reads
  the root `.env` (searching upward from the working directory) and lets existing
  environment variables win. `BACKEND_PORT` defaults to `8080`, `DB_PATH` to
  `./data/my_mood.db`, `GIN_MODE` to `debug`, `LOG_LEVEL` to `info` (`info` or
  `debug`); `AUTH_TOKEN` and `API_KEY` are both required and must be different
  (the server refuses to start otherwise).
- **routes** — `GET /api/health` is always open and returns `{"status":"ok"}`.
  `GET /api/auth/verify` requires `Authorization: Bearer <AUTH_TOKEN>` and backs
  the frontend login screen; `GET /api/sync?since=<revision>` and `POST /api/sync`
  require `Authorization: Bearer <API_KEY>`. both use constant-time comparison;
  missing or wrong tokens return `401` with `WWW-Authenticate: Bearer`. `/api/auth/verify`
  returns `{"status":"ok"}`.
- **push (`POST /api/sync`)** — accepts a grouped JSON payload (`moods`, `scaleMetrics`,
  `checkIns`, `tags`, `tagGroups`, `appSettings`, optional `clearedAt` and
  `knownClearedAt`), at most 10 MiB and one strict JSON document. every record needs a
  non-empty `id` and `updatedAt > 0`; optional `isDeleted` marks a tombstone. valid
  requests are applied in one SQLite transaction: an advancing `clearedAt` physically
  deletes every row in all entity tables; a client whose `knownClearedAt` is older
  than the stored clear marker (and isn't issuing a newer clear) is rejected as stale
  with `{"status":"ok","stale":true}` and writes nothing; otherwise valid records newer
  than the clear marker are upserted with server-assigned `rev` revisions and LWW
  (delete wins equal-timestamp ties, equal active writes with different data
  overwrite, identical replays are no-ops that keep the existing `rev`). invalid
  payloads, including empty/duplicate ids per table, return `400`; successful
  pushes return `{"status":"ok"}`.
- **pull (`GET /api/sync?since=<revision>`)** — returns every record with
  `rev > since` and `updated_at > cleared_at` (default `0`; invalid/negative values
  return `400`), grouped in the same payload shape plus current `cursor` (`seq`),
  `clearedAt` marker and stable database `epoch`, ordered by `rev` ascending within
  each group. soft-deleted records are included as tombstones so clients can delete
  local copies. the frontend pulls incrementally with `since=<cursor>` on routine
  cycles and omits it on full reconciliation cycles (startup, config change, manual
  Sync now, or when a lower cursor / different epoch is detected after a server reset).
- **storage** — one SQLite table per entity (`moods`, `scale_metrics`, `check_ins`,
  `tags`, `tag_groups`, `app_settings`) with `id`, `updated_at`, `is_deleted`, raw JSON
  `data` and a server-owned `rev` revision (`idx_<table>_rev` plus `idx_<table>_updated_at`
  indexes), and a singleton `sync_meta` row holding `cleared_at`, `seq` (global cursor)
  and `epoch` (generated once; detects a reset/replaced database). migrations
  idempotently create the current tables, indexes and singleton metadata row. SQLite
  runs in WAL mode with `busy_timeout=5000`, `foreign_keys=ON`, and a single pooled
  connection.
- **shutdown** — `SIGINT`/`SIGTERM` triggers a graceful HTTP shutdown with a 10-second
  timeout, then closes the database.

the Angular app authenticates with `AuthService` (`core/services/auth.service.ts`):
the login screen sends the entered `.env` `AUTH_TOKEN` to `GET /api/auth/verify`;
on success it caches the raw token under device-local `my_mood_auth_token` and
guards app routes (`authGuard`) until signed out. no token is bundled into the
frontend. the cached token unlocks the app offline after the first successful
sign-in; sign out in **Settings → About** (full-stack build only) clears it and
aborts any in-flight sync.

`SyncService` (`core/services/sync.service.ts`) uses its own device-local
`API_KEY` config (separate from the login `AUTH_TOKEN`) and drives this API with
native `fetch`, `AbortController`, and `cache: 'no-store'`. a pull/LWW-merge/push
cycle runs when sync is enabled and the user is signed in:

- on startup after initial IndexedDB hydration (`AppLoadingService.syncNow()`) — full reconciliation;
- when sync is enabled, or its sync API key / server base URL changes (`updateConfig()`) — full;
- when a signed-in session becomes available (login) and sync is enabled — incremental;
- on the browser `online` event — incremental;
- immediately on backup restore and clear-all (`BackupService` calls `syncNow()`) —
  full reconciliation when sync is enabled, with the pending clear marker kept for
  retry if offline/disabled;
- 1 second after any local repository mutation (`SyncTriggerService.notify()` after
  commits — mood/metric/check-in/tag/settings writes, imports, backup restore, clear-all)
  — incremental (pull `since=<cursor>`, push only dirty records);
- on the Settings **Sync now** button (`syncNow()`) — full.

writes while sync is disabled stay local and are pushed on the next enable/startup
cycle. cycles are single-flight and coalesced: a trigger arriving during an active
cycle sets a pending request (and optional full flag) that the running drain loop
picks up as another pass, and a request arriving as the loop finishes starts a fresh
drain, so triggers are never dropped or run concurrently. transient failures
(network errors, HTTP 408/425/429, 5xx) retry automatically with capped exponential
backoff and jitter (2 s base, 60 s cap), reset by success, manual sync, config changes,
or `online`; permanent failures (400, 401/403, invalid response) wait for the next
trigger. there is no periodic/focus/background trigger when
the app is closed. the device-local config (`enabled`, `apiKey`, `apiBaseUrl`
persisted under `my_mood_sync_config`), revision cursor + server epoch + last-synced
time (`my_mood_sync_state`), and login token (`my_mood_auth_token`) live in
`localStorage`, never in synced `AppSettings` or backups. clear markers
(`appliedClearAt`, `pendingClearAt`) live in the device-local IndexedDB `syncState`
store so they commit atomically with local clears/merges. the Settings Sync section
provides the enable toggle (requires an API key), password **Sync API key** field,
server base URL (default `/api`), status/error + last-synced display, and Sync now
button; frontend-only builds show a placeholder instead. disabling sync or signing
out aborts an in-flight request and leaves local data, server data, sync config, and
sync-progress state untouched; signing back in resumes sync when enabled. ordinary
delete tombstones are retained (no pruning yet); global clear physically deletes rows
and records. each local write marks that record with a local-only `dirty` flag;
incremental cycles pull server revisions after the cursor and push only dirty
records, and full reconciliation cycles pull/push the complete raw snapshot of all
six stores (including tombstones). the push snapshot defensively repairs
missing/invalid metadata and strips `dirty`, and successful pushes clear the flag on
unchanged records. a pending local clear/restore is sent as `clearedAt` with
`knownClearedAt`; the server physically deletes all rows and returns `stale: true`
when the client missed a newer clear, in which case the client re-pulls and retries.
while a local pending marker is newer than the server's `clearedAt`, pulled rows are
not merged (the server snapshot predates the local replacement), so stale or
clock-ahead server rows cannot reappear locally before the clear push succeeds.
on every pull a new `clearedAt` marker physically clears all local data stores
before merging post-clear records, removing unknown/clock-ahead local records too.
a lower server cursor or changed server `epoch` triggers an automatic full
reconciliation. see [`DATA.md`](./DATA.md) for the merge, clear-marker, and
sync-progress rules.
**backend syncing is recommended for self-hosting** so records are persisted in SQLite
and available across devices.

## build & deployment

- **angular build** (`frontend/angular.json`) — production builds use the
  `@angular/build:application` builder, enable the service worker
  (`ngsw-config.json`), include `@fontsource/lato` styles and
  `src/styles/styles.scss`, and enforce initial bundle/style budgets. the
  `frontend-only` configuration replaces `src/environments/environment.ts` with
  `environment.frontend-only.ts` (`authEnabled: false`, `syncEnabled: false`) via
  `fileReplacements`. `npm run build` and `npm run build:frontend-only` also run
  `node scripts/patch-ngsw-shell.mjs`, which moves the entry chunks referenced by
  `index.html` (main, styles, modulepreloaded shared chunks) from the lazy
  `app-chunks` group into the prefetched `app-shell` group so offline loading works
  after the first visit. `app-chunks` uses `updateMode: lazy` so route/feature chunks
  are never prefetched before login or by a background service-worker update.
  development builds skip the service worker manifest.
- **nginx** (`frontend/nginx.conf`) — production template with `try_files` SPA fallback
  to `index.html`; `location = /healthz` returns `200 ok` directly from Nginx (no backend
  needed); `/api/` is proxied to `backend:${BACKEND_PORT}` where `${BACKEND_PORT}` is
  substituted by the official nginx entrypoint (default `8080`) and accepts bodies up
  to 10 MiB to match the backend sync cap. `backend` is resolved at request time via
  Docker's DNS resolver (`127.0.0.11`), so the frontend container can run standalone
  and `/api/*` returns `502` until a backend exists. hashed assets get
  `Cache-Control: public, immutable` for one year; `index.html`, `ngsw.json`, the
  manifest, and unhashed service-worker runtime scripts get
  `no-cache, no-store, must-revalidate`. gzip compression and basic security headers
  are enabled.
- **docker images** — `frontend/Dockerfile` runs `npm ci` and the build selected by
  build arg `BUILD_CONFIGURATION` (`production` by default, `frontend-only` for the
  local-only build) on `node:24-alpine`, then copies output into pinned
  `nginx:1.30.9-alpine` (multi-arch digest) as a config template with `BACKEND_PORT=8080`.
  `backend/Dockerfile` cross-compiles a static binary (`CGO_ENABLED=0`, `-trimpath -ldflags="-s -w"`)
  on `golang:1.27-alpine` and runs it on `alpine:3.22` with `ca-certificates`, `tzdata`,
  `/app/data` and port `8080`. build stages use `$BUILDPLATFORM` so multi-arch
  release builds (`linux/amd64`, `linux/arm64`) run native toolchains.
- **release** (`.github/workflows/release.yml`) — pushing a `v*` tag builds and
  pushes `ghcr.io/gleb-28/my_mood-backend`, `my_mood-frontend` (production) and
  `my_mood-frontend-only` (frontend-only build) with semver, short-SHA and `latest`
  tags, then creates or updates the GitHub release using the matching version
  section from `CHANGELOG.md` (falling back to generated notes when none exists).
  manually running the workflow with a `tag` input (e.g. `v1.0.3`) skips image
  builds and refreshes that existing release's notes.
- **compose** — `.env` (from `.env.example`; in the repo root for a clone or next
  to the downloaded Compose file for a standalone quick install) configures both
  files, and both files pull published GHCR images selected by `IMAGE_TAG`
  (default `latest`).
  `docker-compose.yaml` runs the full stack: SQLite persisted via
  `BACKEND_DATA_DIR` (default `./backend/data`) mounted at `/app/data`; backend
  healthcheck hits `/api/health`; frontend depends on a healthy backend, publishes
  `FRONTEND_PORT` (default `8877`) and healthchecks its own `/healthz`. both compose
  files disable Docker `json-file` logging and keep file logging off by default
  (`LOG_TO_FILE=true` writes combined frontend/backend logs to `./logs/app.log`
  with a shared `timestamp LEVEL service message` format; `LOG_LEVEL=debug`
  enables debug output). `docker-compose.frontend-only.yaml` runs only the
  `my_mood-frontend-only` image: auth is disabled, sync controls show a
  placeholder, no `.env` tokens are needed, `/healthz` stays healthy, and `/api/*`
  returns `502`.
- **deploy** — optional; only for setting up on one machine and deploying to
  another over SSH. [`../deploy/deploy.sh`](../deploy/deploy.sh) syncs the repo
  (including `.env.example` but never `.env`) to a VPS over SSH, preserves remote `.env`/SQLite
  data, pulls images with `pull` before recreating containers with
  `up -d --remove-orphans`, and skips `.env` checks when `FRONTEND_ONLY=true` in
  `deploy/deploy.env`. see [`../deploy/README.md`](../deploy/README.md).
- **CI** (`.github/workflows/ci.yml`) — backend job runs `go vet ./...`,
  `go test ./...`, `go build ./cmd/api`; frontend job runs `npm ci`,
  `npm run build` and `npm run build:frontend-only` on Node 24. the separate
  release workflow runs on version tags.

## shared building blocks

| item                                                | location                                                 | notes                                                                                                                                                                                                                                                                         |
| --------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ModalComponent`                                    | `shared/ui/modal`                                        | Dumb modal shell wrapping Angular CDK `Dialog`. Inputs: `open`, `title`, `size` (`'default'` \| `'wide'`); output: `closed` (backdrop click / ESC). Body projected with `<ng-content>`. Used by all feature modals.                                                           |
| `MoodEntryCardComponent`                            | `shared/ui/card`                                         | Dumb card for a mood entry; `size` `'s'`/`'m'`; takes entry, resolved metrics/check-ins/tags, and an optional parent-supplied `actionButton` template (edit/delete button). Used by Log and History.                                                                          |
| `AccordionComponent`                                | `shared/ui/accordion`                                    | Collapsible section (`[open]`, `(toggle)`, header/body slots). Used by History graphs.                                                                                                                                                                                        |
| `ToggleComponent`                                   | `shared/ui/toggle`                                       | iOS-style switch (`[checked]`, `[disabled]`, `(checkedChange)`). Used by settings sync/preset toggles.                                                                                                                                                                        |
| `RangePickerComponent`                              | `shared/ui/range-picker`                                 | Native range slider bound to a `ScaleMetric` config + value.                                                                                                                                                                                                                  |
| `BottomNavComponent`                                | `shared/ui/bottom-nav`                                   | Primary navigation; taps reset `.content-area` scroll position to the top.                                                                                                                                                                                                    |
| `TextareaAutoResizeDirective`                       | `shared/directives`                                      | grows a `<textarea>` with its content.                                                                                                                                                                                                                                        |
| `SegmentedToggleComponent`                          | `shared/ui/segmented-toggle`                             | Dumb segmented toggle (`options`, `active`, `activeChange`, `stretch`). Used by History week/month/year and Settings week-start.                                                                                                                                              |
| `PeriodNavComponent`                                | `features/history/components/period-nav`                 | Prev/next chevrons + clickable period label that opens the period picker.                                                                                                                                                                                                     |
| `PeriodPickerComponent`                             | `features/history/components/period-picker`              | CDK modal listing periods with entries plus the active period; centers/focuses the selected item and emits the chosen date.                                                                                                                                                   |
| `MoodCalendarComponent`                             | `features/history/components/mood-calendar`              | Calendar grid for the active period (full month or single Monday–Sunday week) with mood dots.                                                                                                                                                                                 |
| `MoodHeatmapComponent`                              | `features/history/components/mood-heatmap`               | Year mood heatmap with a persisted weeks/months layout toggle, month labels, legend and clickable days.                                                                                                                                                                       |
| `MoodCountsComponent`                               | `features/history/components/mood-counts`                | Mood count bars with percentages.                                                                                                                                                                                                                                             |
| `MonthlyMoodBarGraphComponent`                      | `features/history/components/monthly-mood-bar-graph`     | Year average monthly mood bars, colored by mood score.                                                                                                                                                                                                                        |
| `WeekdayMoodBarGraphComponent`                      | `features/history/components/weekday-mood-bar-graph`     | Year average daily mood per weekday bars (ordered from the week-start setting).                                                                                                                                                                                               |
| `MonthlyActivityBarGraphComponent`                  | `features/history/components/monthly-activity-bar-graph` | Compact Jan–Dec activity count bars used by year check-ins and tags.                                                                                                                                                                                                          |
| `HistoryGraphsComponent`                            | `features/history/components/history-graphs`             | Mood graph (+ year monthly & weekday mood bars) + collapsible scale-metric graphs.                                                                                                                                                                                            |
| `HistoryLogComponent`                               | `features/history/components/history-log`                | History entry list + lazy-load footer.                                                                                                                                                                                                                                        |
| `HistoryCheckInsComponent` / `HistoryTagsComponent` | `features/history/components/*`                          | Check-in maps / tag-group stats blocks (month strips or year monthly bars).                                                                                                                                                                                                   |
| `HistoryPeriodViewComponent`                        | `features/history/pages/period-view`                     | Lazy-loaded History subpage shared by week and month: composes calendar, counts, graphs, check-ins, tags, log.                                                                                                                                                                |
| `YearViewComponent`                                 | `features/history/pages/year-view`                       | Lazy-loaded History year subpage: composes heatmap, counts, yearly graphs, monthly activity bars, tags, log.                                                                                                                                                                  |
| `HistoryRangePipe`                                  | `features/history/pipes`                                 | `historyRange` pipe: renders the range noun (`week` / `month` / `year`) in templates.                                                                                                                                                                                         |
| `LoadOnViewportDirective`                           | `shared/directives`                                      | `[appLoadOnViewport]` emits `(loadOnViewport)` when the host scrolls into view; re-arms after each emit so it keeps paging. Used by History log lazy loading.                                                                                                                 |
| `SpinnerComponent`                                  | `shared/ui/spinner`                                      | dumb loading spinner (`size` `sm`/`md`/`lg`), renders the global `.g-spinner` Material icon.                                                                                                                                                                                  |
| `PageLoaderComponent`                               | `shared/ui/page-loader`                                  | initial full-page loading animation shown by `AppShellComponent` while `AppLoadingService` hydrates data; min 300 ms.                                                                                                                                                         |
| `AppLoadingService`                                 | `core/services/app-loading.service.ts`                   | root loading state: triggered by the authenticated shell, loads all state, kicks off a background `SyncService.syncNow()` after hydration, controls the full-page loader and the route progress bar (min 350 ms, muted during initial load), and cleans up timers on destroy. |
| `LoggedAtPipe`                                      | `shared/pipes`                                           | shows log time as `14:30` for same-day, `Dec 8 · 14:30` otherwise.                                                                                                                                                                                                            |
| Date helpers                                        | `shared/helpers/date.helpers.ts`                         | `startOfDay`, `startOfMonth`, `endOfMonth`, `isSameDay`, `isOnDay`, `isSameDate`, `daysInMonth`, `isFutureDate`, `formatRelativeDay`, `formatFullDate`. **All date math belongs here** — do not inline `new Date(...).getTime()` arithmetic in components.                    |
| `LocalStorageService`                               | `core/services`                                          | typed `getJSON/setJSON/getString/setString/remove` with error safety. Used for UI-only state (expanded panels), login token, and device-local sync config/state.                                                                                                              |
| `NotificationService`                               | `core/services`                                          | transient toasts (`success/error/info`) rendered as lightweight DOM toasts; states call it on add/update/delete.                                                                                                                                                              |
| `PwaUpdateService`                                  | `core/services`                                          | checks the SW for updates every 2 min, prompts to reload on `VERSION_READY`, and shows a one-time post-update toast from pending/last-seen version markers.                                                                                                                   |

## theming & styling

- global styles: `src/styles/styles.scss` is the entry point; it composes focused
  partials in `src/styles/` (`_variables`, `_fonts`, `_base`, `_utilities`, `_chips`,
  `_buttons`, `_forms`, `_primitives`, `_toasts`, `_transitions`). chartist's base
  line-chart rules live in `_chartist-base.scss` and are mixed into the graph
  components instead of being imported globally. component-specific styling stays in
  each component's `.scss`.
- theme tokens: `src/styles/_variables.scss` — CSS custom properties for mood colors
  (`--mood-1`…`--mood-5`), accent, backgrounds, text, borders, custom metric/check-in
  and tag group color palettes (`--metric-color-*`, `--metric-preset-*`,
  `--tag-group-color-*`). a `@media (prefers-color-scheme: dark)` block switches the
  palette automatically.
- mixins (`hover` guards against stuck mobile hover): `src/styles/_mixins.scss`.
- **lowercase UI**: `html, body { text-transform: lowercase; }` — every label, title and
  button is lowercase by default. `.section-title` re-forces uppercase for section
  headers. keep this in mind when adding text: write it naturally, the transform handles
  presentation.
- native **view transitions** (fade up/down) are defined in `src/styles/_transitions.scss`
  and enabled via `withViewTransitions()` in the router config.
- text selection is globally disabled except in inputs / `.selectable` elements.
- **modal styling**: CDK renders the overlay shell (backdrop, overlay container) directly
  under `<body>`, outside any component's DOM. root modal classes (`.app-modal`,
  `.app-modal--wide`, `.app-modal-backdrop`, `.cdk-overlay-container`, `.g-modal-actions`)
  therefore live in `shared/ui/modal/modal.component.scss`, which is **not** emulated-scoped
  (`ViewEncapsulation.None`). styles for a modal's _content_ stay in the owning feature's
  component `.scss` (e.g. `day-entry-modal.component.scss`) — projected content is stamped
  with the feature component's own scope, so those rules still apply inside the overlay.
