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

- [] drop unused migrations in idb for prev data model versions

### P2 — soon

- [] beatiful pdf data export
- [] auth
- [] env file

### P3 — nice-to-have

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
