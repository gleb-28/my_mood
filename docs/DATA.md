# data model & storage

my_mood is **local-first**: all domain data lives in the browser's IndexedDB
database named `my_mood`, and the app works without a server. the optional Go
backend in [`../backend/`](../backend/README.md) can mirror the same records
into SQLite through the `/api/sync` API protected by its own `API_KEY`. the
Angular client stays local-first, unlocks behind a single-token login verified by
`/api/auth/verify` using a separate `AUTH_TOKEN` and cached on the device, and
syncs in the background when enabled using the configured `API_KEY`; sync remains
off by default.

this document describes the logical data model, the physical IndexedDB schema,
the backend sync storage, and the import/export formats.

## logical model overview

```text
MoodEntry (one per calendar day)
 ├─ score: 1..5                      (the core mood)
 ├─ note: string
 ├─ scaleMetrics: ScaleMetricValue[] ─┐  value-only; links by id
 ├─ checkIns:     string[]            ─┼─▶ resolved at display time against settings
 └─ tags:         string[]            ─┘
                 │
                 ▼
Settings (separate stores, user-defined definitions)
 ├─ ScaleMetric   (sliders)  ── id, label, min, max, icon, color, isPreset, isEmoji
 ├─ CheckIn       (toggles)  ── id, label, icon, color, isEmoji
 ├─ TagGroup                 ── id, label, order, color
 ├─ Tag                      ── id, label, groupId
 └─ AppSettings   (singleton)── weekStartDay
```

key principle: **a mood entry stores only values and ids, never
labels/icons/colors.** All presentation data (label, icon, color, min/max)
lives in the settings stores and is joined in at read time. this means:

- editing a metric/check-in's color in settings instantly restyles **all**
  historical entries.
- deleting a metric/check-in does not corrupt old entries — the stale id is
  simply dropped when resolving.

## records — typescript interfaces

all interfaces live in each feature's `data/*.models.ts`. every persisted record
extends the shared sync metadata in `core/data/sync.models.ts`:

```ts
interface SyncMeta {
  updatedAt: number; // Unix ms of last local/remote modification (LWW clock)
  isDeleted: boolean; // true = soft-delete tombstone, hidden from the UI
  dirty?: boolean; // local-only pending-push flag; stripped before sending/exporting
}
```

normal edits/deletes never physically remove rows from IndexedDB: deletes set
`isDeleted: true` and stamp a new `updatedAt`, keeping a tombstone for sync. the only
exception is **Clear all data**, which physically empties the stores (see the clear
marker rules below). records that were never saved (e.g. `AppSettings` defaults, which
use `updatedAt: 0`) are not stored. `SyncInput<T>` omits the metadata fields for
new/edited payloads; repositories stamp and return the full record using a local
logical clock (`stampActive`/`stampDeleted`/`nextSyncTimestamp`) so consecutive local
writes are strictly ordered even within the same millisecond and never fall behind
observed server timestamps. `normalizeSyncMeta()` backfills missing metadata during
migrations and legacy backup imports; v8 of the IndexedDB schema also marks all
pre-existing rows `dirty` so their first incremental sync uploads them.

### mood — `features/moods/data/mood.models.ts`

```ts
type MoodScore = 1 | 2 | 3 | 4 | 5;

interface MoodEntry extends SyncMeta {
  id: string; // UUID
  timestamp: number; // start-of-day (00:00) for the day this entry represents
  loggedAt: number; // exact moment it was saved/created
  score: MoodScore;
  note: string;
  scaleMetrics: ScaleMetricValue[];
  checkIns: string[]; // CheckIn ids
  tags: string[]; // Tag ids
  imported?: boolean; // true only for entries added by the Daylio CSV importer
}
```

- `timestamp` vs `loggedAt`: an entry is keyed to a **day** (`timestamp`) but may
  be created/edited later (`loggedAt`). the `loggedAt` pipe shows just the time
  when both fall on the same day, otherwise a full `Mon D · HH:mm`. for entries
  added by the Daylio CSV importer, the card shows `imported` instead of a log time;
  the flag is preserved by JSON backup export/restore (and sync), so entries imported
  from Daylio keep showing `imported` after a restore round trip.
- `MOOD_SCALE` maps a score to `{ icon, color, label }` (Terrible → Great) using
  the `--mood-N` CSS variables.

### scale metrics — `features/scale-metrics/data/scale-metrics.models.ts`

```ts
interface ScaleMetric extends SyncMeta {
  // definition (settings)
  id: string;
  label: string;
  min: number; // custom metrics: 1..10
  max: number;
  icon: string; // material icon name OR emoji
  color: string;
  isPreset: boolean;
  isEmoji: boolean;
}

interface ScaleMetricValue {
  // what an entry stores
  scaleMetricId: string;
  value: number;
}
```

`SCALE_METRIC_PRESETS` defines the two built-in preset definitions
(`preset-stress`, `preset-energy`) without metadata; toggling a preset on stamps a
fresh active record, so re-enabling it after a tombstone gets a newer timestamp.
`SCALE_METRIC_COLORS` is the custom-metric color palette. Palette entries,
preset colors and tag group colors are CSS custom-property tokens (for example
`var(--metric-color-1)` and `var(--metric-preset-stress)`) defined in
`src/styles/_variables.scss` with light/dark variants; legacy palette hex
values are normalized to tokens when records are loaded.

### check-ins — `features/check-ins/data/check-in.models.ts`

```ts
interface CheckIn extends SyncMeta {
  // definition + what gets resolved for display
  id: string;
  label: string;
  icon: string;
  color: string;
  isEmoji: boolean;
}
```

an entry stores only `string[]` of check-in ids. `CHECK_IN_COLORS` is the
palette.

### tags — `features/tags/data/tag.models.ts`

```ts
interface TagGroup extends SyncMeta {
  id: string;
  label: string;
  order: number;
  color: string;
}
interface Tag extends SyncMeta {
  id: string;
  label: string;
  groupId: string;
}
interface TagWithStats extends Tag {
  count: number;
  dates: number[];
} // computed, not stored
```

`EXPANDED_TAGS_STORAGE_KEY` (localStorage) remembers expanded tag rows in
history.

### app settings — `features/settings/data/app-settings.models.ts`

```ts
interface AppSettings extends SyncMeta {
  id: 'singleton';
  weekStartDay: 0 | 1;
} // 0=sun, 1=mon
```

### history view models — `features/history/data/history.models.ts`

```ts
interface CalendarDay {
  date: Date | null;
  day: number;
  isToday: boolean;
  moodScore?: MoodScore;
}
```

plus `EXPANDED_GRAPHS_STORAGE_KEY` (localStorage) for expanded metric graphs.
these are UI-only and never persisted to IndexedDB.

## indexeddb schema

defined once in `core/data/idb.ts` (`MoodTrackerDBSchema`). version **9**.

| store          | key path | indexes                         | value                                        |
| -------------- | -------- | ------------------------------- | -------------------------------------------- |
| `moods`        | `id`     | `by-timestamp` (number)         | `MoodEntry`                                  |
| `appSettings`  | `id`     | —                               | `AppSettings` (single doc, id `'singleton'`) |
| `scaleMetrics` | `id`     | —                               | `ScaleMetric`                                |
| `checkIns`     | `id`     | —                               | `CheckIn`                                    |
| `tags`         | `id`     | `by-group` (string → `groupId`) | `Tag`                                        |
| `tagGroups`    | `id`     | `by-order` (number)             | `TagGroup`                                   |
| `syncState`    | `key`    | —                               | `{ key, value }` numeric sync bookkeeping    |

access is centralised through two helpers in `idb.ts`:

- `getDB()` — returns a memoised `Promise<IDBPDatabase>`, opening the DB and creating the
  current schema on first call (repairing/backfilling sync metadata on pre-v8 upgrades
  and marking legacy records dirty).
- `getStore(name, mode)` — typed object store for a given store and transaction mode.
  repositories use this exclusively; components never touch idb directly.

data stores keep full records including tombstones. normal reads filter out
`isDeleted` records; `*IncludingDeleted` repository methods (and `putRaw`) expose raw
records for sync/restore. writes stamp `isDeleted = false` and a fresh logical-clock
`updatedAt`; deletes write tombstones with a fresh `updatedAt`. the device-local
`syncState` store holds two numeric clear markers — `appliedClearAt` (highest clear
marker applied locally) and `pendingClearAt` (local **Clear all data** waiting for a
successful push) — updated in the same IndexedDB transaction as the clear itself.

## repositories & state — what writes where

| feature       | repository               | store(s)            | state service       | key state api                                                                                             |
| ------------- | ------------------------ | ------------------- | ------------------- | --------------------------------------------------------------------------------------------------------- |
| moods         | `MoodRepository`         | `moods`             | `MoodState`         | `entries`, `todayEntry`, `saveEntryForDate`, `deleteMood`, `importEntries`                                |
| scale metrics | `ScaleMetricsRepository` | `scaleMetrics`      | `ScaleMetricsState` | `metrics`, `activePresets`, `customMetrics`, `resolve(values)`, `togglePreset`, `add`, `update`, `delete` |
| check-ins     | `CheckInsRepository`     | `checkIns`          | `CheckInsState`     | `checkIns`, `resolve(ids)`, `add`, `update`, `delete`                                                     |
| tags          | `TagRepository`          | `tags`, `tagGroups` | `TagsState`         | `tags`, `groups`, `groupedTags`, `addGroup/updateGroup/deleteGroup`, `addTag/updateTag/deleteTag`         |
| app settings  | `AppSettingsRepository`  | `appSettings`       | `AppSettingsState`  | `settings`, `weekStartDay`, `setWeekStartDay`                                                             |

### the `resolve()` join

entries store values/ids only. display enrichment happens via:

- `ScaleMetricsState.resolve(values: ScaleMetricValue[]): ResolvedScaleMetric[]`
  — returns each value joined with its `ScaleMetric` (label/min/max/icon/color/isEmoji).
  unknown ids are dropped.
- `CheckInsState.resolve(ids: string[]): CheckIn[]` — same idea for check-ins.
- `TagsState.resolve(ids: string[]): { tag: Tag; group: TagGroup }[]` — tag + owning group.

templates call e.g. `scaleMetricsState.resolve(entry.scaleMetrics)` and iterate the
result. this is why the entry is self-contained (just numbers) yet still renders richly
after settings changes. UI components (like `MoodEntryCardComponent`) are dumb — the
feature page resolves and passes these arrays in as inputs.

## localstorage (device-local)

IndexedDB holds all domain data. `localStorage` is used for UI-only state and
device-local auth/sync settings, through `LocalStorageService` (typed JSON,
error-safe):

| key                       | meaning                                                                 |
| ------------------------- | ----------------------------------------------------------------------- |
| `my_mood_expanded_graphs` | which metric graphs are expanded on History                             |
| `my_mood_expanded_tags`   | which tag rows are expanded on History                                  |
| `my_mood_auth_token`      | verified login `AUTH_TOKEN` (raw string, device-local only)             |
| `my_mood_sync_config`     | `{ enabled, apiKey, apiBaseUrl }` device-local sync config (`API_KEY`)  |
| `my_mood_sync_state`      | `{ version, cursor, lastSyncedAt, epoch }` server revision cursor, server database epoch, and last successful sync |

components never call `localStorage` directly — they go through the service.
the login token, sync config (including the sync `API_KEY`), revision cursor, and
server epoch are per-device: they are never added to `AppSettings` or included in
backup exports. clear markers (`appliedClearAt`/`pendingClearAt`) live in the
device-local IndexedDB `syncState` store, also never synced as records or backed up.

## frontend auth

`core/services/auth.service.ts` (`AuthService`) owns the app's single-token login
gate:

- the login screen (`features/auth/login`) sends the entered token to
  `GET /api/auth/verify` with `Authorization: Bearer <token>`, `cache: 'no-store'`,
  and no token in the static bundle; its logo uses `favicon.ico`.
- the backend compares it to the root `.env` `AUTH_TOKEN` (separate from the sync
  `API_KEY`); valid tokens return `200 {"status":"ok"}`, missing/wrong tokens
  return `401`.
- on success the raw token is saved under device-local `my_mood_auth_token` and
  exposed as a signal. `authGuard` protects `log`, `history`, and `settings`,
  redirecting unauthenticated visits to `/login`; `guestGuard` keeps signed-in
  users off `/login`.
- the cached token unlocks the app on later visits without contacting the
  server, so offline use works after one successful online sign-in. network
  errors during login show `could not reach the server` and do not cache a token.
- **Settings → About → Sign out** clears the token and returns to `/login`; local
  IndexedDB data and sync config are kept. signing out also aborts an in-flight
  sync cycle; signing back in resumes sync when it is enabled.
- the authenticated shell (`app-shell.component.ts`) and all feature routes
  (including lazy history routes) are lazy-loaded behind `authGuard`. before login
  the client only loads the Angular/main/auth/login chunks, never log/history/
  settings/sync chunks; the auth guard redirects instead of loading the shell.
- the **frontend-only** build (`environment.frontend-only.ts`) compiles with
  `authEnabled: false` and `syncEnabled: false`: there is no login gate or sign
  out control, the app opens directly on `/log`, and no backend/token is needed.

## frontend sync client

`core/services/sync.service.ts` (`SyncService`) mirrors the same IndexedDB data to
`/api/sync` when enabled and signed in; scheduled/background operations are no-ops
while disabled or signed out. it reads the bearer token from sync config `apiKey`
(the root `.env` `API_KEY`), separate from the login `AUTH_TOKEN` used by
`AuthService`; an enabled cycle without an API key reports a status error instead of
calling the API. the Settings page (**Settings → Sync**) edits the device-local
config (enable toggle requiring an API key, password **Sync API key** field, server
base URL defaulting to `/api`) and shows status (`disabled | idle | syncing |
error`), last-synced time, and a manual **Sync now** button; signals also expose
`cursor`, `error`, and `lastSyncedAt`. in the frontend-only build this section is
replaced by an unavailable placeholder and `SyncService` is disabled.

### sync protocol (server revisions, incremental by default)

the server assigns a monotonically increasing **revision** (`rev`) to every accepted
write and exposes its latest revision as `cursor` (`sync_meta.seq`) on every pull.
the client stores that cursor in `my_mood_sync_state`; `GET /api/sync?since=<cursor>`
returns only records with `rev > cursor`, so incremental pulls never depend on client
clock timestamps and cannot miss an older-timestamp record uploaded later by another
device. local writes use a strictly increasing logical timestamp
(`stampActive`/`stampDeleted`/`nextSyncTimestamp`) so same-millisecond edits are
distinct and new edits sort after observed server records/clear markers; clear and
restore markers are also forced strictly past any marker already known locally. every
record also carries a local-only `dirty` flag; IndexedDB v8 marks all legacy rows
dirty so the first incremental cycle uploads pre-existing local data.

each sync cycle:

1. **pull** — routine cycles call `GET /api/sync?since=<cursor>`; full reconciliation
   cycles call `GET /api/sync` without `since`. both use
   `Authorization: Bearer <sync API_KEY>`. the response shape is validated and
   normalized before any write. the response includes the server's current `cursor`,
   `clearedAt` marker (0 when never cleared) and stable database `epoch`. if an
   incremental response reports a `cursor` lower than requested, or a non-empty
   `epoch` different from the stored one (reset/replaced server database), the
   client immediately re-fetches with no `since`, pushes a full local snapshot and
   adopts the new epoch. revision and epoch detection also handle server resets where
   the new database already has records.
2. **apply clear marker (before merge)** — the client combines the server
   `clearedAt` with its local `pendingClearAt` from IndexedDB `syncState`. if that
   marker is newer than `appliedClearAt`, every local data store is physically
   cleared in one IndexedDB transaction and `appliedClearAt` advances. this wipes
   records even when their timestamps are ahead of the clearing device (clock skew)
   or were created by another device that never saw the clear. legitimate post-clear
   records returned by the server are merged in the next step and survive.
   when this device's pending clear/restore marker is newer than the server's
   `clearedAt`, the server snapshot predates that local replacement, so pulled rows
   are not merged; the push step clears the server and uploads post-clear records
   first (preventing stale or clock-ahead pulled rows from reappearing locally).
3. **merge** — all six stores are merged in one IndexedDB read-write transaction.
   `SyncRepository.mergeRemote()` applies LWW by `updatedAt`. at equal timestamps:
   a tombstone beats an active record (delete wins ties); an equal clean local record
   accepts the server copy (server authoritative for already-synced rows); an equal
   dirty local record is kept and pushed afterwards (the backend accepts equal active
   writes as last-writer-wins). remote records are stored clean (`dirty: false`);
   newer dirty local records are left untouched until pushed.
4. **enforce clear threshold** — after merging, every remaining record with
   `updatedAt <= activeClearAt` is physically removed, so stale pulled records or
   records below a pending local clear cannot reappear. if merging/clearing changed
   local data, all feature states are reloaded from IndexedDB.
5. **cursor** — the client persists the response `cursor` and `epoch` in
   `my_mood_sync_state` (not derived from record timestamps). if this cycle later
   fails, the advance is still safe because remote records were already merged and
   dirty/pending local state is retained for retry.
6. **push** — routine cycles snapshot only locally modified records (`dirty: true`,
   including tombstones) and send them to `POST /api/sync` with the same sync
   `API_KEY`; full reconciliation cycles send a complete normalized snapshot of all
   six stores. the body carries `knownClearedAt` (the highest clear marker this
   client has applied) and, when a local clear is pending, `clearedAt`. local writes
   set `dirty: true`; after a successful push the flag is cleared only on records
   whose `updatedAt`/`isDeleted` still match what was sent (a local edit made during
   the request keeps its flag). a pending clear marker is cleared only after its
   push succeeds. if the server reports `{ "stale": true }` because a newer global
   clear landed after this client's pull, dirty flags and the pending clear are kept
   and the loop immediately re-pulls the marker and retries. the push is skipped
   when there are no records to send and no pending clear. the backend treats an
   identical replay (same `updatedAt`, `isDeleted` and payload) as a no-op and does
   not assign it a new revision, so retried pushes and startup snapshots do not
   churn cursors or re-emit records to other clients.

### clear all data

**Settings → Clear all data** (`BackupService.clearAllData()` →
`BackupRepository.clearAll()`) physically deletes every record from all six
IndexedDB stores and writes `pendingClearAt`/`appliedClearAt` in `syncState` in the
same transaction. the marker is strictly newer than any marker already known locally
(so clearing still advances even if the device clock is behind); an immediate full
sync is attempted when sync is enabled, and any remaining pending marker is pushed
later if sync is disabled/offline. the push sends `clearedAt`; the backend advances its global
marker, physically deletes every row in all six server tables in the same SQLite
transaction, and rejects writes from clients whose `knownClearedAt` is older than the
server marker (`{ "stale": true }`). other devices pull the marker, physically clear
all local data stores before merging (so unknown ids, clock-ahead records and records
below the marker are all removed), and then apply any legitimate post-clear records.
normal single-record deletes still use soft-delete tombstones; only **Clear all data**
is a global physical reset. the legacy `my_mood_pending_clear_at` localStorage key is
migrated into IndexedDB `syncState` on startup.

the global marker is stored in IndexedDB `syncState` (not localStorage) so it commits
atomically with the local clear/merge. changing `apiBaseUrl` resets the cursor, epoch
and `lastSyncedAt` for the new server. disabling sync or signing out aborts any
in-flight request and leaves local data, server data, sync config, cursor and pending
clear markers untouched; signing back in resumes sync when enabled. before building a
push snapshot, `SyncRepository.snapshot(onlyDirty?)` defensively normalizes and
persists metadata for any record missing `updatedAt`/`isDeleted` (moods fall back to
`loggedAt`/`timestamp`, other stores to the current time), so legacy or
interrupted-migration rows cannot fail backend validation.

### automatic triggers

`SyncService` runs automatically:

- on app startup after initial IndexedDB hydration (`AppLoadingService.syncNow()`),
  once the user is signed in — full reconciliation;
- when sync is enabled, or when the sync API key / server URL changes
  (`updateConfig()`) — full reconciliation (changing the server URL also resets the
  cursor/epoch);
- when a signed-in session becomes available (login) and sync is enabled —
  incremental;
- when the browser fires `online` after reconnecting — incremental;
- after backup restore and clear-all (`BackupService` calls `syncNow()`) — an
  immediate full sync attempt when sync is enabled; the pending clear marker also
  survives offline/disabled cycles for retry;
- on a 1-second debounce after any local repository mutation — mood create/edit/
  delete, bulk/Daylio imports, metric/check-in changes, tag/group changes, app
  settings saves, backup restore, and clear-all all call `SyncTriggerService.notify()`
  after their transaction commits (and only after commits, so failed writes are not
  pushed); this runs an incremental cycle (changed records only);
- on a manual **Sync now** from Settings (`syncNow()`) — full reconciliation.

there is no periodic timer, tab-focus/visibility trigger, or background sync when the
app is closed; changes made while closed are reconciled on the next startup or
manual cycle. writes made while sync is disabled are retained locally and pushed on
the next enable/startup cycle. cycles are single-flight and coalesced: a trigger that
arrives while one is running sets a pending request/full flag that the active loop
picks up for another pull/merge/push pass instead of overlapping IDB or network work,
and requests arriving as the loop finishes start a fresh drain. transient failures
(network errors, HTTP 408/425/429, and 5xx) retry automatically with capped
exponential backoff plus jitter (2 s base, 60 s cap), reset by a successful cycle,
manual **Sync now**, config change, or the browser `online` event; permanent failures
(`400`, `401`/`403`, or an invalid response shape) are not retried until the next
explicit trigger or settings change. `syncNow()`/`scheduleSync()` short-circuit when
sync is disabled, signed out, or no sync API key is present; an enabled cycle without
an API key reports a status error instead of calling the API.

tombstones for ordinary deletes are retained on both sides (no pruning yet); global
**Clear all data** physically deletes rows instead. the local-only `dirty` flag is
stripped before sending/exporting and never stored by the backend.

## indexeddb schema version & history

the database is **`my_mood`**, schema version **9** (`core/data/idb.ts`). `getDB()`
opens the connection and, on upgrade, idempotently creates any missing stores/indexes
for the current schema. legacy migrations (copying from the old `mood-tracker-db`
database or from `mood_tracker*` localStorage keys, and normalizing embedded
metric/check-in objects) have been removed.

### schema versions (`upgrade` in `getDB()`)

- **v1** — `moods` (+ `by-timestamp` index).
- **v2** — `appSettings`, `tags`, `tagGroups`.
- **v3** — renamed settings stores to `scaleMetrics` / `checkInsSetting`.
- **v4** — `checkInsSetting` → `checkIns`.
- **v5** — backfills `updatedAt` and `isDeleted` on every existing record (moods use
  `loggedAt`, falling back to `timestamp`; other stores use the migration time).
- **v6** — re-runs the metadata backfill to repair databases that opened at v5 without
  written metadata: the v5 migration used raw cursor callbacks on `idb`'s wrapped
  transaction, so the callbacks never ran. the sync snapshot also normalizes records
  defensively and persists any repaired metadata.
- **v7** — adds the timezone-independent `day` key to existing moods (derived from
  their local calendar date) and keeps `timestamp` anchored to local start of day.
- **v8** — adds the `syncState` store for device-local clear markers and marks every
  pre-existing record `dirty` so the first incremental sync uploads local data that
  predates the dirty-flag protocol.
- **v9** — re-runs the idempotent store/index creation without data backfill so a
  database that reached v8 without `syncState` gets the missing store and sync works.

## backend sync storage (sqlite)

the optional Go backend stores a server-side mirror of syncable records in SQLite
(path from `DB_PATH`, default `./data/my_mood.db`; the compose volume maps
`BACKEND_DATA_DIR` to `/app/data`). SQLite uses pure-Go
[`github.com/glebarez/sqlite`](https://github.com/glebarez/sqlite) (no CGO),
WAL mode, `busy_timeout=5000`, `foreign_keys=ON`, and a single pooled connection.
`database.Migrate` idempotently creates every table/index and upgrades older sync
schemas in place.

| table           | content                            |
| --------------- | ---------------------------------- |
| `moods`         | `MoodEntry` records                |
| `scale_metrics` | `ScaleMetric` definitions          |
| `check_ins`     | `CheckIn` definitions              |
| `tags`          | `Tag` definitions                  |
| `tag_groups`    | `TagGroup` definitions             |
| `app_settings`  | `AppSettings` singleton record     |

each entity table has the same physical shape:

| column       | type    | meaning                                         |
| ------------ | ------- | ----------------------------------------------- |
| `id`         | TEXT PK | record id (same id the frontend uses)           |
| `updated_at` | INTEGER | last-write-wins timestamp in Unix milliseconds  |
| `is_deleted` | INTEGER | `1` for a soft-deleted tombstone, else `0`      |
| `data`       | TEXT    | full record serialized as JSON                  |
| `rev`        | INTEGER | server-assigned change revision (monotonic)     |

indexes: `idx_<table>_updated_at` on `(updated_at)` and `idx_<table>_rev` on `(rev)`.
a singleton `sync_meta` table `(id = 1)` stores `cleared_at` (global clear marker, `0`
when never cleared), `seq` (latest assigned revision / pull cursor) and `epoch` (random
database id generated on first migration; preserved across normal restarts, used by
clients to detect a reset/replaced database). migration also assigns increasing `rev`
values to pre-revision rows and adds `rev`/`seq`/`epoch` columns idempotently.

### sync metadata & payload

the server wraps each frontend record with sync metadata (`SyncMeta` in
`backend/internal/models/sync.go`):

```ts
interface SyncMeta {
  id: string;
  updatedAt: number; // positive Unix milliseconds; required
  isDeleted?: boolean; // soft-delete tombstone
}
```

server record shapes mirror the frontend models plus `SyncMeta`: `MoodEntry`
(adds `SyncMeta`, keeping `timestamp`, `loggedAt`, `score`, `note`,
`scaleMetrics`, `checkIns`, `tags`, optional `imported`), `ScaleMetric`,
`CheckIn`, `Tag`, `TagGroup`, and `AppSettings`. the frontend TypeScript models
carry the same `updatedAt` and `isDeleted` fields plus a local-only optional
`dirty` pending-push flag that is stripped before sending/exporting and never
stored by the backend. `SyncService` exchanges the records through this payload.

both `/api/sync` endpoints use this grouped payload (`SyncPayload`):

```ts
interface SyncPayload {
  moods: MoodEntry[];
  scaleMetrics: ScaleMetric[];
  checkIns: CheckIn[];
  tags: Tag[];
  tagGroups: TagGroup[];
  appSettings: AppSettings[];
  clearedAt?: number; // request: pending local clear marker; response: server clear marker
  knownClearedAt?: number; // request only: highest server clear marker the client has applied
  cursor?: number; // response only: latest server revision (current pull cursor)
  epoch?: string; // response only: stable server database id
}
```

- **`GET /api/auth/verify`** — requires `Authorization: Bearer <AUTH_TOKEN>` and
  returns `200 {"status":"ok"}`; used by the frontend login gate. missing or wrong
  tokens return `401` with `WWW-Authenticate: Bearer`. `AUTH_TOKEN` must be set and
  must differ from `API_KEY`.
- **`POST /api/sync`** — requires `Authorization: Bearer <API_KEY>`. request body
  is limited to 10 MiB and must be one JSON object with no trailing documents
  (`null`, arrays, malformed JSON and extra documents return `400`; oversized bodies
  return `413`). every record needs a
  non-empty `id` and `updatedAt > 0`, and duplicate ids within one table are rejected
  as malformed; validation failures return `400`. the whole
  request is applied atomically in one SQLite transaction:
  - if `clearedAt` is newer than the stored marker, the marker advances and every
    row in all six entity tables is physically deleted (rows that existed when the
    clear happened are gone regardless of timestamp).
  - a push from a client whose `knownClearedAt` is older than the server's existing
    marker (and which is not issuing a newer clear itself) is stale: no records are
    written and the response is `200 {"status":"ok","stale":true}` so the client can
    re-pull the marker and retry.
  - otherwise valid records with `updatedAt > cleared_at` are upserted with
    last-write-wins and assigned new sequential `rev` values. an incoming active
    record replaces a stored row only when it is newer, or equal when the stored row
    is active (equal active writes: last writer wins). deletes win timestamp ties:
    an incoming active record cannot overwrite a stored tombstone at the same
    timestamp, while an incoming tombstone at the same timestamp replaces an active
    row. records at or before the clear marker are ignored. replaying an identical
    record (same timestamp, `isDeleted` and data) is a no-op: it does not consume a
    `rev`, so retries and startup snapshots do not churn the cursor.
  - returns `200 {"status":"ok"}` (or the `stale` response above).
- **`GET /api/sync?since=<revision>`** — requires `Authorization: Bearer <API_KEY>`.
  returns every record whose server `rev > since` and `updated_at > cleared_at`
  grouped in the payload shape, ordered by `rev` ascending, plus the server's current
  `cursor` (`seq`), `clearedAt` marker and `epoch`. tombstones are included so clients
  can delete local copies. `since` defaults to `0` when omitted; invalid or negative
  values return `400 {"error":"invalid since parameter"}`. omitting `since` is a full
  snapshot. because the cursor is server revision based, client clock skew and equal
  timestamps cannot hide changes from incremental pulls.
- `GET /api/health` is unauthenticated and returns `{"status":"ok"}`.

the exact Go structs and handler behavior live in `backend/internal/models/sync.go`,
`backend/internal/repository/sync.go`, and `backend/internal/handlers/sync.go`; see
[`../backend/README.md`](../backend/README.md) for configuration and curl examples.

## import / export formats

### csv export (human-readable)

settings → _export data_ downloads `my_mood-entries-YYYY-MM-DD.csv` — **all** mood
entries, one row each, oldest → newest. built by `buildEntriesCsv()` in
`features/settings/data/export-csv.ts` and downloaded by `BackupService.exportCsvToFile()`.

| column | content |
| --- | --- |
| `Date` | local `YYYY-MM-DD` of the entry day (`timestamp`) |
| `Weekday` | full weekday name of the entry day (e.g. `Tuesday`) |
| `Logged At` | when the entry was saved: local `YYYY-MM-DD HH:MM` (`loggedAt`) |
| `Mood` | score label (`Terrible` … `Great`), not the number |
| `Note` | free-text note |
| _one column per scale metric_ | metric label as header, `<value>/<max>` for the entry (e.g. `4/10`, empty if unset) |
| _one column per check-in_ | check-in label as header, `yes` / `no` |
| `Tags` | `group: #tag` pairs, space-separated |

only labels are exported (no ids, colors, icons). cells are RFC-4180 escaped
(quotes doubled, fields with commas/newlines quoted), CRLF line endings, and a
UTF-8 BOM so Excel opens emoji/accents correctly.

### json backup

settings → _backup_ exports a **full backup** JSON document containing every
persisted store, and restores from it. the logic lives in
`features/settings/data/backup.service.ts` (`BackupService`), with the shape
defined in `features/settings/data/backup.models.ts`:

```ts
const BACKUP_VERSION = 2;

interface BackupData {
  version: number; // 2
  exportedAt: number; // Date.now()
  entries: MoodEntry[];
  scaleMetrics: ScaleMetric[];
  checkIns: CheckIn[];
  tagGroups: TagGroup[];
  tags: Tag[];
  appSettings: AppSettings;
}
```

- **export** — `BackupService.exportToFile()` snapshots all five active feature states
  (tombstones and the local-only `dirty` push flag are excluded) and downloads
  `my_mood-backup-YYYY-MM-DD.json`; records include their sync metadata.
- **import** — `parseBackup(file)` validates the current-format shape (matching
  `BACKUP_VERSION` with all required fields), `summarize(backup)` produces counts for
  the confirm dialog, and `importBackup(backup)` performs a global dataset replacement.
  in one IndexedDB transaction it physically removes every record from all six data
  stores (including old tombstones), advances the global clear marker strictly past
  any known marker, and writes every restored record as a fresh active record stamped
  strictly after that marker (`isDeleted = false`, `dirty = true`). that makes the
  restored dataset replace existing server rows (including rows with different ids
  or arrivals this device never saw), survive an earlier server clear marker, and get
  pulled by other devices on their next sync. `loggedAt`, the canonical `day`,
  timestamps, and the Daylio-only `imported` flag are preserved, so entries originally
  added by the Daylio CSV importer keep showing `imported` after an export/restore
  round trip (only those entries have the flag). an immediate full sync is attempted
  when sync is enabled; pending replacement markers are pushed later otherwise.
  `BackupRepository` runs the replacement in one transaction, so a failure aborts the
  write and leaves existing data untouched; state signals are re-hydrated from
  IndexedDB after the transaction commits. legacy entries-only (v1) files are rejected.
- **clear all** — `BackupService.clearAllData()` physically deletes every record from
  all six IndexedDB stores and records a strictly advancing
  `pendingClearAt`/`appliedClearAt` marker in the device-local `syncState` store in one
  transaction, reloads defaults in memory, and attempts an immediate full sync when
  enabled. the next sync pushes `clearedAt` (with `knownClearedAt`); the backend advances
  its global clear marker, physically deletes every row in all six server tables, and
  rejects stale pushes from clients that have not seen the marker (`stale: true`).
  other devices pull the marker, physically clear all local data stores before merging
  post-clear records, and therefore remove records with ids the clearing device never
  saw and clock-ahead records that would otherwise survive a timestamp comparison.
  `my_mood_pending_clear_at` is no longer used (migrated into `syncState` on startup).

### daylio csv import (merge)

settings → _import_ → **import from Daylio** reads a Daylio CSV export and **adds only
missing days**. an existing my_mood entry for a date is never touched (our data wins).

- **file format** — daylio's export header: `full_date,date,weekday,time,mood,activities,scales,note_title,note`
  (`scales` is optional for older exports). `full_date` (`YYYY-MM-DD`) and `mood` are
  required; `time` is parsed when present (12h `1:30 PM` or 24h `13:30`). cells follow
  RFC-4180 (quoted fields, doubled quotes, embedded commas/newlines for notes).
- **mood mapping** — daylio mood names map to our 1–5 score: `awful`/`terrible`→1,
  `bad`/`poor`→2, `meh`/`okay`/`ok`/`neutral`→3, `good`→4, `great`/`rad`→5 (a plain
  number 1–5 is also accepted). Daylio's default names are `awful,bad,meh,good,rad`.
- **notes** — `note_title` and `note` are combined as `title: note`; when there is no
  title only the note is kept (and a title with no body is kept as-is).
- **multiple rows per day** — daylio allows several moods per day; we keep **one entry per
  day**. the earliest row's score/time wins, activities are merged (deduped), notes are
  joined with a newline, and scale values are merged by scale name (last row wins).
- **activities → tags** — each activity is matched to an existing tag by label
  (case-insensitive, across all tag groups) and reuses it. missing tags are created in a
  tag group labelled `activities` (reused if it already exists, otherwise created).
  `entry.tags` holds those tag ids; `checkIns` stays empty.
- **scales → scale metrics** — the `scales` cell is a ` | `-separated list like
  `Stress: 7/10 | Energy: High (8/10) | Weight: 72.5`. `Stress` maps to the built-in
  `preset-stress` metric and `Energy` to `preset-energy` (the preset is enabled if it
  was off); any other scale reuses a metric with the same label (case-insensitive) or
  creates a custom `ScaleMetric` with `min: 1` and `max` taken from the rating (or 10 by
  default). values are stored as `ScaleMetricValue` in `entry.scaleMetrics`.
- **entry shape** — imported entries have `imported: true`, `tags` from activities,
  `scaleMetrics` from scales, empty `checkIns`; `loggedAt` is the Daylio row time.
- **batched writes** — all missing activities are collected and created with one
  `TagsState.addMany()` call (group + tags in a single transaction), and all missing
  scale metrics with one `ScaleMetricsState.addMany()` call, before the missing entries
  are saved via `MoodState.addMissingEntries()`. each batch emits one notification instead
  of one per new tag/metric.
- parsing/conversion helpers live in `features/settings/data/daylio-import.ts`
  (`parseDaylioCsv`, `daylioRowsToEntries`); the merge is
  `BackupService.importDaylioCsv(file)` → `MoodState.addMissingEntries()`.
- **idempotent** — re-importing the same file adds nothing (all days already exist).

```ts
interface DaylioImportResult {
  totalDays: number;        // days in the CSV
  addedDays: number;        // days added (had no existing entry)
  skippedDays: number;      // days kept as-is (already existed)
  addedTags: number;        // new tags created in the activities group
  addedScaleMetrics: number; // new custom scale metrics created
}
```

the settings UI (`SettingsComponent`) only calls the service and shows confirmation
dialogs / feedback; it holds no data logic itself.
