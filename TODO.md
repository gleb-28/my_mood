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

- [] chartist cleanup: call `chart.detach()` before recreating and in `ngOnDestroy`, stop wiping the DOM with `innerHTML = ''`, and remove the duplicate initial render (`ngAfterViewInit` + rebuild effect) — `src/app/features/moods/mood-graph/mood-graph.component.ts:52-80`, `src/app/features/scale-metrics/scale-metric-graph/scale-metric-graph.component.ts:52-81`; done when old chart instances stop leaving responsive/resize listeners behind
- [] drop unused migrations in idb for prev data model versions — remove legacy DB (`mood-tracker-db`), legacy localStorage copy, old schema upgrade branches and `normalizeLegacyEntry` from the startup path (`src/app/core/data/idb.ts:50-67, 77-131, 141-299, 322-340`); done when `getDB()` returns without awaiting legacy migrations

### P2 — soon

- [] history stats: build one `Map<dayStart, MoodEntry>` per entries array instead of rescanning all entries per day in `latestEntryForDay` and `checkInCompletedDays` (`src/app/features/history/data/history.stats.ts:125-128, 505-527`); reuse it across mood series, calendars, scale series, year graphs, heatmap and check-ins; done when year view does one pass over entries per shared map
- [] history stats: remove repeated full scans/sorts in `buildMonthlyAverageMood` and `buildTagStats` (`src/app/features/history/data/history.stats.ts:371-381, 530-548`) and avoid unnecessary sorting in period/month filters where ordering is not needed
- [] pass period-scoped entries to history children instead of all entries — calendar uses all entries (`src/app/features/history/data/history.state.ts:155-162`), graphs receive `allEntries()` (`src/app/features/history/pages/period-view/period-view.component.html:22-24`, `src/app/features/history/pages/year-view/year-view.component.html:31-33`, `src/app/features/history/components/history-graphs/history-graphs.component.html:1`), check-ins scan all entries (`src/app/features/history/pages/period-view/period-view.component.html:32-37`, `src/app/features/history/pages/year-view/year-view.component.html:41-46`, `src/app/features/check-ins/check-in-map-list/check-in-map-list.ts:27-30`)
- [] import performance: batch new tag/metric writes and notifications in Daylio import (`src/app/features/settings/data/backup.service.ts:246-313`); make `importBackup`/`clearAllData` atomic or rollback-safe (`src/app/features/settings/data/backup.service.ts:167-205`)
- [] remove Material from the initial bundle: replace root `MatSnackBar` in `NotificationService` with a small custom toast (`src/app/core/services/notification.service.ts:1-18`); currently drags ~107 KiB Material+CDK into the initial chunk
- [] consolidate dialogs and drop `@angular/material`: replace `MatDialog`-based `ConfirmDialogComponent` (`src/app/shared/services/dialog.service.ts`, `src/app/shared/ui/confirm-dialog/`) with existing CDK `ModalComponent`; replace `MatSlider` in `RangePickerComponent` with native range input/custom slider; remove `@angular/material` dependency, theme generation and duplicate overlay stack
- [] service worker: stop prefetching every lazy chunk — change `ngsw-config.json:7, 14-15` `installMode: "prefetch"` on `/*.js` / `/*.css` to lazy/prefetch only the shell; done when lazy route chunks download on navigation, not on install
- [] fonts/assets: load Latin-only Lato subsets (`@fontsource/lato/latin-400.css`, `latin-700.css` in `angular.json:55-58`), remove unreferenced duplicate `public/fonts/material-icons.woff2` (128 KiB) and evaluate subsetting/replacing Material Icons (woff2 128 KiB + woff 165 KiB) — current media/fonts ~404 KiB
- [] history pagination race: track and cancel the 150 ms `loadMoreEntries` timer on period change/destroy (`src/app/features/history/data/history.state.ts:221-231`) so a pending page does not inflate the next period
- [] period picker cleanup: track/cancel effect timeout and 30×16 ms retry loop, replace global `.cdk-overlay-container .period-picker-list` query with template-scoped element reference and clean up on close/destroy (`src/app/features/history/components/period-picker/period-picker.component.ts:33-38, 50-71`)
- [] `TagsState.groupedTags`: sort a copy instead of mutating `_groups()` in place and index tags by group to avoid O(groups × tags) (`src/app/features/tags/data/tag.state.ts:22-28`)
- [] reactive "today": `MoodState.todayEntry` uses non-reactive `new Date()` and stays stale across midnight (`src/app/features/moods/data/mood.state.ts:21-23`); expose a reactive today signal updated on focus/visibility or midnight timer

### P3 — nice-to-have

- [] global stylesheet cleanup: remove Material theme (`src/styles/styles.scss:1-2, 19-26`), Chartist CSS (`:4`) and Material Icons font (`:5`) imports after dropping those deps; split/scope remaining global overrides in 941-line `styles/styles.scss`
- [] `ModalComponent`: store and unsubscribe `backdropClick`/`keydownEvents` subscriptions in `closeDialog()`/`ngOnDestroy()` instead of relying on stream completion (`src/app/shared/ui/modal/modal.component.ts:77-79`)
- [] `TextareaAutoResizeDirective`: cancel untracked `setTimeout` on destroy or use `afterNextRender` (`src/app/shared/directives/textarea-auto-resize.directive.ts:11`)
- [] `AppLoadingService`: add `takeUntilDestroyed` to router event subscription for consistency (`src/app/core/services/app-loading.service.ts:48-59`)
- [] keep `HistoryComponent` scroll listener removal + timer cleanup pattern (`src/app/features/history/history.component.ts:89, 106-109`) intact when refactoring history
- [] remove dead `HistoryPlaceholderComponent` (`src/app/features/history/components/history-placeholder/history-placeholder.component.ts`; keep `HistoryRangePipe` — actively used by `CheckInMapList`)
- [] deduplicate mood entry form markup: extract shared form fields/component from the edit block (`src/app/features/moods/day-entry-modal/day-entry-modal.component.html:17-122`), create block (`:218-323`) and `src/app/features/moods/log/log.component.html:25-133`; `MoodEntryForm` already centralizes state
- [] drop legacy v1 backup support from `parseBackup` when no longer needed (`src/app/features/settings/data/backup.service.ts:112`)
- [] beatiful pdf data export
- [] auth
- [] env file
- [] localization
- [] graph colorful dots and line depended on mood color
- [] restore prev rout when user switches pages(behavior setting)

## Done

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
- [x] short import paths (@core/_, @features/_, @shared/*)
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
