# TODO

## How we work with this list

- Keep items small and outcome-focused; define what “done” means.
- Priority:
  - **P1** — critical
  - **P2** — soon
  - **P3** — nice-to-have
- Use checkboxes:
  - `[ ]` — todo / in progress
  - `[x]` — done

## Backlog

### P1 — critical

_none_

### P2 — soon

- [ ] frontend/backend testing — unit and integration coverage for key Angular state/services and Go API handlers, wired into the existing checks/CI
- [ ] toggle custom scale metrics, check-ins and tags — enable/disable each tracker type in Settings, hiding its form and history sections without deleting stored data

### P3 — nice-to-have

- [ ] beautiful PDF data export — generate a printable/shareable PDF report of mood entries and statistics
- [ ] localization — extract UI strings and support at least one additional language
- [ ] restore previous route when switching pages — behavior setting that remembers and returns to the last visited period/page
- [ ] reminder notifications? — optional local daily reminder to log a mood (decide whether wanted, then handle notification permission and scheduling)

## Done

- [x] host a free frontend-only instance — deploy the frontend-only PWA publicly at no cost (local-first, no backend/accounts) so anyone can try it without self-hosting
- [x] mood-colored graph dots and line — mood graph points use each entry's mood color and the line/area use a matching SVG gradient, reapplied on Chartist re-renders
- [x] release 1.0.1: bumped frontend package/lockfile and in-app version to 1.0.1 (shared `APP_VERSION`), added a toast notification after the PWA reloads into an updated version, updated CHANGELOG
- [x] drop old migration schemas — removed legacy IndexedDB pre-v8 backfill/upgrade branches, backend SQLite old-schema upgrade/rev-backfill migrations, and the legacy localStorage pending-clear migration; current schemas are created idempotently, tests and docs updated
- [x] release prep: aligned frontend package and lockfile version to 1.0.0 (matching the in-app version), added CHANGELOG for the initial release, renamed/organized README screenshots, verified docs links and release checks
- [x] readme update (polishing + pictures + description): added badges, screenshot gallery with captions, consolidated feature overview, quick-start/sync/deployment links and updated project structure
- [x] custom metric colors in css vars and adaptive to dark mode: scale metric presets/palette, check-in palette and tag group palette now use `--metric-color-*`, `--metric-preset-*` and `--tag-group-color-*` CSS custom properties with dark-mode overrides; legacy stored palette hex colors are normalized to tokens on load and chip tints use `color-mix` so CSS variables work without alpha string concatenation
- [x] dependency refresh: frontend on Angular 22 (`@angular/*` 22.3.x, CDK 22.3.5) with TypeScript 6.0 (Angular 22 peer range), Fontsource 6 (Material Icons asset path updated), latest Prettier/RxJS/tslib and Angular 22 migrations applied; backend Go modules updated (Gin 1.13, pure-Go SQLite 1.64, validator, QUIC and x/\* packages), `go mod tidy`, backend checks and both Angular builds pass
- [x] docker & deployment polish: Nginx `/api/` 10 MiB body cap matching backend, no-cache for unhashed PWA/service-worker runtime files, gzip + basic security headers, pinned `nginx:1.30.9-alpine` multi-arch digest, Node 24 in frontend image/CI/docs, Compose `json-file` log rotation (10m × 3), deploy script syncs `.env.example`, skips `.env` checks for frontend-only, builds before recreating containers with `--pull` and cache preserved, backend `.dockerignore` ignores local `api`/`*.db*`, docs updated
- [x] backend polishing refactor: split migration schema/versioning helpers, hardened JSON handling (reject `null`/array/trailing documents, return `413` for >10 MiB bodies), constant-time SHA-256 token checks, trusted-proxy disabled + `no-store`/`nosniff` API headers, cleaner sync repository helpers/query reuse, handler tests, `make check`, docs updated
- [x] frontend auth gate: separate `.env` `AUTH_TOKEN` login (distinct from sync `API_KEY`) verified via `GET /api/auth/verify`, route guards, lazy authenticated shell and feature/history routes so no feature chunks load before login, device-local cached token for offline unlock after first sign-in, sign out in Settings, frontend-only build with no auth gate and a sync placeholder, service-worker `app-chunks` with lazy update mode, docs updated
- [x] generatig api keys on creating .env(added instruction to README)
- [x] Settings sync UI: enable/disable toggle (requires API key), password API key + server base URL fields, live status/error + last-synced label, Sync now button, Toggle disabled support, privacy copy updated; docs updated
- [x] Angular sync service: device-local `SyncConfig`/cursor persistence, pull → LWW merge → raw push (including tombstones), cursor advance only from pulled records, payload validation, abortable/coalesced sync, no-op when disabled, debounced pushes via `SyncTriggerService`, auto sync on enable/startup/online, docs updated
- [x] frontend data model updates: added shared `SyncMeta` (`updatedAt`/`isDeleted`) to all six records, IndexedDB v5 metadata backfill migration (repaired in v6), tombstone-aware repositories (soft deletes, active-only reads, raw sync access), soft-delete clear/backup replace preserving metadata, and legacy backup normalization; documented in `docs/DATA.md`
- [x] env file
- [x] global stylesheet cleanup: remove Material theme (`src/styles/styles.scss:1-2, 19-26`), Chartist CSS (`:4`) and Material Icons font (`:5`) imports after dropping those deps; split/scope remaining global overrides in 941-line `styles/styles.scss`
- [x] `ModalComponent`: store and unsubscribe `backdropClick`/`keydownEvents` subscriptions in `closeDialog()`/`ngOnDestroy()` instead of relying on stream completion (`src/app/shared/ui/modal/modal.component.ts:77-79`)
- [x] remove Material from the initial bundle: replace root `MatSnackBar` in `NotificationService` with a small custom toast (`src/app/core/services/notification.service.ts:1-18`); currently drags ~107 KiB Material+CDK into the initial chunk
- [x] consolidate dialogs and drop `@angular/material`: replace `MatDialog`-based `ConfirmDialogComponent` (`src/app/shared/services/dialog.service.ts`, `src/app/shared/ui/confirm-dialog/`) with existing CDK `ModalComponent`; replace `MatSlider` in `RangePickerComponent` with native range input/custom slider; remove `@angular/material` dependency, theme generation and duplicate overlay stack
- [x] deduplicate mood entry form markup: extract shared form fields/component from the edit block (`src/app/features/moods/day-entry-modal/day-entry-modal.component.html:17-122`), create block (`:218-323`) and `src/app/features/moods/log/log.component.html:25-133`; `MoodEntryForm` already centralizes state
- [x] remove dead `HistoryPlaceholderComponent` (`src/app/features/history/components/history-placeholder/history-placeholder.component.ts`; keep `HistoryRangePipe` — actively used by `CheckInMapList`)
- [x] drop legacy v1 backup support from `parseBackup` when no longer needed (`src/app/features/settings/data/backup.service.ts:112`)
- [x] `TextareaAutoResizeDirective`: cancel untracked `setTimeout` on destroy or use `afterNextRender` (`src/app/shared/directives/textarea-auto-resize.directive.ts:11`)
- [x] `AppLoadingService`: add `takeUntilDestroyed` to router event subscription for consistency (`src/app/core/services/app-loading.service.ts:48-59`)
- [x] keep `HistoryComponent` scroll listener removal + timer cleanup pattern (`src/app/features/history/history.component.ts:89, 106-109`) intact when refactoring history
- [x] `TagsState.groupedTags`: sort a copy instead of mutating `_groups()` in place and index tags by group to avoid O(groups × tags) (`src/app/features/tags/data/tag.state.ts:22-28`)
- [x] period picker cleanup: track/cancel effect timeout and 30×16 ms retry loop, replace global `.cdk-overlay-container .period-picker-list` query with template-scoped element reference and clean up on close/destroy (`src/app/features/history/components/period-picker/period-picker.component.ts:33-38, 50-71`)
- [x] history pagination race: track and cancel the 150 ms `loadMoreEntries` timer on period change/destroy (`src/app/features/history/data/history.state.ts:221-231`) so a pending page does not inflate the next period
- [x] fonts/assets: removed duplicate `public/fonts/material-icons.woff2` and dropped Material Icons' legacy woff fallback (custom woff2-only `@font-face`); kept full Lato language coverage (latin + latin-ext) and the full Material Icons glyph set (custom trackers/check-ins accept arbitrary icon names) — built media/fonts reduced from ~404 KiB to ~224 KiB
- [x] service worker: prefetch only the app shell (`index.html`, manifest, main/styles and index-referenced initial chunks via postbuild `scripts/patch-ngsw-shell.mjs`); lazy route chunks stay in the lazy `app-chunks` group (`updateMode: lazy`) and download on navigation
- [x] import performance: Daylio import batches new tag/group and metric writes (single transaction + one notification per batch); JSON backup import and clear-all run in one cross-store transaction via `BackupRepository`
- [x] history year view: mood heatmap, yearly mood/scale graphs with month labels, monthly average daily mood bar graph, monthly activity bars for check-ins and tags
- [x] submit button for today log entry and view of today entry. also user log only one entry for each day
- [x] see and log entry pressing on calendar day
- [x] add graph to history page
- [x] change emojis to custom colorful icons
- [x] neat subtitles for calendar, mood count, graph, log
- [x] docker compose
- [x] install google font manually
- [x] graph enhancements: smooth line, make icons colored also and marging left them so they aligned with mood count icons, graph labels should auto hide when there is a lot of them
- [x] add pages animation
- [x] no-select, no zoom for mobiles
- [x] add to model also logged timestamp and if it logged on different day do not show time, show full date when it was logged(now it shows 12:00)
- [x] also add percent in mood count
- [x] add custom scale with custom scaling from 3 to 10
- [x] refreshed design
- [x] add hideble graphs for every scale
- [x] add cusom checkmark
- [x] add custom tag group and tags(and grouped tagged count in history)
- [x] add settings to import/export (full backup: entries + scale metrics + check-ins + tags + app settings)
- [x] beautiful prompt dialog, non blovking prompt for pwa updates
- [x] refactor history page
- [x] readme
- [x] make note strict peoperty
- [x] reuse scss classes (g- prefixed global classes + shared ui components: accordion, toggle, notification/snackbar)
- [x] in-app notifications
- [x] short import paths (@core/_, @features/_, @shared/\*)
- [x] reuse modal component (dumb CDK-backed <app-modal>)
- [x] Daylio CSV import done — adds missing days only
- [x] lazy loading log entries — history log list shows 10 entries, next page loads when the spinner footer scrolls into view (reusable `appLoadOnViewport` directive + `app-spinner` component + global `.g-spinner`)
- [x] history subpages: week / month / year toggle — week and month implemented via shared `period-view`; year placeholder; history split into reusable components (mood-calendar, mood-counts, history-graphs, history-log, history-check-ins, history-tags, period-nav, range toggle, historyRange pipe)
- [x] history range toggle links to current period; week view reuses month blocks with range-aware calendar/graphs/check-in days
- [x] day-dot strip supports month-prefixed labels (week view)
- [x] history subpages as lazy-loaded subroutes (`/history/week`, `/history/month`, `/history/year`; shell + router-outlet, toggle renders router links, `HistoryState.range` derived from URL)
- [x] specific years,months, weeks should be dynamic subroutes also (`/history/week/:period`, `/history/month/:period`, `/history/year/:period`)
- [x] smart sticky top nav bar for history page (shows on scroll up, hides on scroll down) to switch beetwen months/years and look at graph
- ~~[] ability to hide nav history bar and remember the state in local storage~~
- [x] add "to current month/week/year" btn in history page(implemeted with changable state of nav bar select )
- [x] crypto.randomUUID() lazy polyfill for http hosting
- [x] bug: if u close window model pressing on outta model overlay it doesnt open model again
- [x] press period title in month/week/year history view to open a scrollable list of only periods with entries and jump to one
- [x] submit forms on enter
- ~~[] toggle stress and energy scale line on mood graph~~
- [x] drop unused migrations in idb for prev data model versions — removed legacy DB (`mood-tracker-db`), legacy localStorage copy, old schema upgrade branches and `normalizeLegacyEntry`; `getDB()` now opens/creates the current schema directly
- [x] chartist cleanup: call `chart.detach()` before recreating and in `ngOnDestroy`, stop wiping the DOM with `innerHTML = ''`, and remove the duplicate initial render (`ngAfterViewInit` + rebuild effect) — `src/app/features/moods/mood-graph/mood-graph.component.ts:52-80`, `src/app/features/scale-metrics/scale-metric-graph/scale-metric-graph.component.ts:52-81`; done when old chart instances stop leaving responsive/resize listeners behind
- [x] history stats: shared cached `Map<dayStart, MoodEntry>` (`buildDayEntryMap`) reused across mood/scale series, calendars, year heatmap, year graphs and check-ins
- [x] history stats: single-pass `buildMonthlyAverageMood`/`buildTagStats`; period/month filters no longer sort (log order handled once in `HistoryState`)
- [x] history: period-scoped entries passed to calendar, graphs, check-ins and tags instead of all entries
