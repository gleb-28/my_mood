# Data Model & Storage

my_mood is **local-first**: all data lives in the browser's IndexedDB database named
`my_mood`. There is no server. This document describes the logical data model, the
physical IndexedDB schema, and the migration history.

---

## 1. Logical model overview

```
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

Key principle: **a mood entry stores only values and ids, never labels/icons/colors.**
All presentation data (label, icon, color, min/max) lives in the settings stores and is
joined in at read time. This means:

- Editing a metric/check-in's color in Settings instantly restyles **all** historical
  entries.
- Deleting a metric/check-in does not corrupt old entries — the stale id is simply
  dropped when resolving.

---

## 2. Records — TypeScript interfaces

All interfaces live in each feature's `data/*.models.ts`.

### Mood — `features/moods/data/mood.models.ts`

```ts
type MoodScore = 1 | 2 | 3 | 4 | 5;

interface MoodEntry {
  id: string; // UUID
  timestamp: number; // start-of-day (00:00) for the day this entry represents
  loggedAt: number; // exact moment it was saved/created
  score: MoodScore;
  note: string;
  scaleMetrics: ScaleMetricValue[];
  checkIns: string[]; // CheckIn ids
  tags: string[]; // Tag ids
  imported?: boolean; // true for entries brought in from an external import (e.g. Daylio)
}
```

- `timestamp` vs `loggedAt`: an entry is keyed to a **day** (`timestamp`) but may be
  created/edited later (`loggedAt`). The `loggedAt` pipe shows just the time when both
  fall on the same day, otherwise a full `Mon D · HH:mm`. For `imported` entries the card
  shows `imported` instead of a log time.
- `MOOD_SCALE` maps a score to `{ icon, color, label }` (Terrible → Great) using the
  `--mood-N` CSS variables.

### Scale metrics — `features/scale-metrics/data/scale-metrics.models.ts`

```ts
interface ScaleMetric {
  // definition (Settings)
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

`SCALE_METRIC_PRESETS` defines the two built-ins (`preset-stress`, `preset-energy`).
`SCALE_METRIC_COLORS` is the custom-metric color palette.

### Check-ins — `features/check-ins/data/check-in.models.ts`

```ts
interface CheckIn {
  // definition + what gets resolved for display
  id: string;
  label: string;
  icon: string;
  color: string;
  isEmoji: boolean;
}
```

An entry stores only `string[]` of check-in ids. `CHECK_IN_COLORS` is the palette.

### Tags — `features/tags/data/tag.models.ts`

```ts
interface TagGroup {
  id: string;
  label: string;
  order: number;
  color: string;
}
interface Tag {
  id: string;
  label: string;
  groupId: string;
}
interface TagWithStats extends Tag {
  count: number;
  dates: number[];
} // computed, not stored
```

`EXPANDED_TAGS_STORAGE_KEY` (localStorage) remembers expanded tag rows in history.

### App settings — `features/settings/data/app-settings.models.ts`

```ts
interface AppSettings {
  id: 'singleton';
  weekStartDay: 0 | 1;
} // 0=Sun, 1=Mon
```

### History view models — `features/history/data/history.models.ts`

```ts
interface CalendarDay {
  date: Date | null;
  day: number;
  isToday: boolean;
  moodScore?: MoodScore;
}
```

Plus `EXPANDED_GRAPHS_STORAGE_KEY` (localStorage) for expanded metric graphs. These are
UI-only and never persisted to IndexedDB.

---

## 3. IndexedDB schema

Defined once in `core/data/idb.ts` (`MoodTrackerDBSchema`). Version **4**.

| Store          | Key path | Indexes                         | Value                                        |
| -------------- | -------- | ------------------------------- | -------------------------------------------- |
| `moods`        | `id`     | `by-timestamp` (number)         | `MoodEntry`                                  |
| `appSettings`  | `id`     | —                               | `AppSettings` (single doc, id `'singleton'`) |
| `scaleMetrics` | `id`     | —                               | `ScaleMetric`                                |
| `checkIns`     | `id`     | —                               | `CheckIn`                                    |
| `tags`         | `id`     | `by-group` (string → `groupId`) | `Tag`                                        |
| `tagGroups`    | `id`     | `by-order` (number)             | `TagGroup`                                   |

Access is centralised through two helpers in `idb.ts`:

- `getDB()` — returns a memoised `Promise<IDBPDatabase>`, opening the DB and creating the
  current schema on first call.
- `getStore(name, mode)` — typed object store for a given store and transaction mode.
  Repositories use this exclusively; components never touch idb directly.

---

## 4. Repositories & state — what writes where

| Feature       | Repository               | Store(s)            | State service       | Key state API                                                                                             |
| ------------- | ------------------------ | ------------------- | ------------------- | --------------------------------------------------------------------------------------------------------- |
| moods         | `MoodRepository`         | `moods`             | `MoodState`         | `entries`, `todayEntry`, `saveEntryForDate`, `deleteMood`, `importEntries`                                |
| scale metrics | `ScaleMetricsRepository` | `scaleMetrics`      | `ScaleMetricsState` | `metrics`, `activePresets`, `customMetrics`, `resolve(values)`, `togglePreset`, `add`, `update`, `delete` |
| check-ins     | `CheckInsRepository`     | `checkIns`          | `CheckInsState`     | `checkIns`, `resolve(ids)`, `add`, `update`, `delete`                                                     |
| tags          | `TagRepository`          | `tags`, `tagGroups` | `TagsState`         | `tags`, `groups`, `groupedTags`, `addGroup/updateGroup/deleteGroup`, `addTag/updateTag/deleteTag`         |
| app settings  | `AppSettingsRepository`  | `appSettings`       | `AppSettingsState`  | `settings`, `weekStartDay`, `setWeekStartDay`                                                             |

### The `resolve()` join

Entries store values/ids only. Display enrichment happens via:

- `ScaleMetricsState.resolve(values: ScaleMetricValue[]): ResolvedScaleMetric[]`
  — returns each value joined with its `ScaleMetric` (label/min/max/icon/color/isEmoji).
  Unknown ids are dropped.
- `CheckInsState.resolve(ids: string[]): CheckIn[]` — same idea for check-ins.
- `TagsState.resolve(ids: string[]): { tag: Tag; group: TagGroup }[]` — tag + owning group.

Templates call e.g. `scaleMetricsState.resolve(entry.scaleMetrics)` and iterate the
result. This is why the entry is self-contained (just numbers) yet still renders richly
after Settings changes. UI components (like `MoodEntryCardComponent`) are dumb — the
feature page resolves and passes these arrays in as inputs.

---

## 5. localStorage (UI-only)

IndexedDB holds all domain data. `localStorage` is used **only** for ephemeral UI state,
through `LocalStorageService` (typed JSON, error-safe):

| Key                       | Meaning                                     |
| ------------------------- | ------------------------------------------- |
| `my_mood_expanded_graphs` | which metric graphs are expanded on History |
| `my_mood_expanded_tags`   | which tag rows are expanded on History      |

Components never call `localStorage` directly — they go through the service.

---

## 6. Schema version & history

The database is **`my_mood`**, schema version **4** (`core/data/idb.ts`). `getDB()` opens
the connection and, on upgrade, idempotently creates any missing stores/indexes for the
current schema. Legacy migrations (copying from the old `mood-tracker-db` database or from
`mood_tracker*` localStorage keys, and normalizing embedded metric/check-in objects) have
been removed.

### Schema versions (`upgrade` in `getDB()`)

- **v1** — `moods` (+ `by-timestamp` index).
- **v2** — `appSettings`, `tags`, `tagGroups`.
- **v3** — renamed settings stores to `scaleMetrics` / `checkInsSetting`.
- **v4** — `checkInsSetting` → `checkIns`.

---

## 7. Import / export formats

### CSV export (human-readable)

Settings → _Export Data_ downloads `my_mood-entries-YYYY-MM-DD.csv` — **all** mood
entries, one row each, oldest → newest. Built by `buildEntriesCsv()` in
`features/settings/data/export-csv.ts` and downloaded by `BackupService.exportCsvToFile()`.

| Column | Content |
| --- | --- |
| `Date` | local `YYYY-MM-DD` of the entry day (`timestamp`) |
| `Weekday` | full weekday name of the entry day (e.g. `Tuesday`) |
| `Logged At` | when the entry was saved: local `YYYY-MM-DD HH:MM` (`loggedAt`) |
| `Mood` | score label (`Terrible` … `Great`), not the number |
| `Note` | free-text note |
| _one column per scale metric_ | metric label as header, `<value>/<max>` for the entry (e.g. `4/10`, empty if unset) |
| _one column per check-in_ | check-in label as header, `yes` / `no` |
| `Tags` | `group: #tag` pairs, space-separated |

Only labels are exported (no ids, colors, icons). Cells are RFC-4180 escaped (quotes
doubled, fields with commas/newlines quoted), CRLF line endings, and a UTF-8 BOM so
Excel opens emoji/accents correctly.

### JSON backup

Settings → _Backup_ exports a **full backup** JSON document containing every
persisted store, and restores from it. The logic lives in
`features/settings/data/backup.service.ts` (`BackupService`), with the shape defined in
`features/settings/data/backup.models.ts`:

```ts
const BACKUP_VERSION = 2;

interface BackupData {
  version: number; // 2
  exportedAt: number; // Date.now()
  entries: MoodEntry[];
  scaleMetrics?: ScaleMetric[];
  checkIns?: CheckIn[];
  tagGroups?: TagGroup[];
  tags?: Tag[];
  appSettings?: AppSettings;
}
```

- **Export** — `BackupService.exportToFile()` snapshots all five feature states and
downloads `my_mood-backup-YYYY-MM-DD.json`.
- **Import** — `parseBackup(file)` validates the shape (must have numeric `version` and
  `entries[]`), `summarize(backup)` produces counts for the confirm dialog, and
  `importBackup(backup)` replaces the data. Entries are always replaced; each settings
  store is replaced **only if present** in the file. Original timestamps are preserved.
  The replacement runs in one IndexedDB transaction via `BackupRepository` (all stores),
  so a failure aborts the write and leaves the existing data untouched; state signals are
  re-hydrated from IndexedDB after the transaction commits.
- **Legacy v1 files** (entries only, no settings fields) are still accepted — they
  replace entries and leave current settings untouched.
- **Clear all** — `BackupService.clearAllData()` clears every store in one IndexedDB
  transaction and resets settings to defaults in memory after reloading.

### Daylio CSV import (merge)

Settings → _Import_ → **Import from Daylio** reads a Daylio CSV export and **adds only
missing days**. An existing my_mood entry for a date is never touched (our data wins).

- **File format** — Daylio's export header: `full_date,date,weekday,time,mood,activities,scales,note_title,note`
  (`scales` is optional for older exports). `full_date` (`YYYY-MM-DD`) and `mood` are
  required; `time` is parsed when present (12h `1:30 PM` or 24h `13:30`). Cells follow
  RFC-4180 (quoted fields, doubled quotes, embedded commas/newlines for notes).
- **Mood mapping** — Daylio mood names map to our 1–5 score: `awful`/`terrible`→1,
  `bad`/`poor`→2, `meh`/`okay`/`ok`/`neutral`→3, `good`→4, `great`/`rad`→5 (a plain
  number 1–5 is also accepted). Daylio's default names are `awful,bad,meh,good,rad`.
- **Notes** — `note_title` and `note` are combined as `title: note`; when there is no
  title only the note is kept (and a title with no body is kept as-is).
- **Multiple rows per day** — Daylio allows several moods per day; we keep **one entry per
  day**. The earliest row's score/time wins, activities are merged (deduped), notes are
  joined with a newline, and scale values are merged by scale name (last row wins).
- **Activities → tags** — each activity is matched to an existing tag by label
  (case-insensitive, across all tag groups) and reuses it. Missing tags are created in a
  tag group labelled `activities` (reused if it already exists, otherwise created).
  `entry.tags` holds those tag ids; `checkIns` stays empty.
- **Scales → scale metrics** — the `scales` cell is a ` | `-separated list like
  `Stress: 7/10 | Energy: High (8/10) | Weight: 72.5`. `Stress` maps to the built-in
  `preset-stress` metric and `Energy` to `preset-energy` (the preset is enabled if it
  was off); any other scale reuses a metric with the same label (case-insensitive) or
  creates a custom `ScaleMetric` with `min: 1` and `max` taken from the rating (or 10 by
  default). Values are stored as `ScaleMetricValue` in `entry.scaleMetrics`.
- **Entry shape** — imported entries have `imported: true`, `tags` from activities,
  `scaleMetrics` from scales, empty `checkIns`; `loggedAt` is the Daylio row time.
- **Batched writes** — all missing activities are collected and created with one
  `TagsState.addMany()` call (group + tags in a single transaction), and all missing
  scale metrics with one `ScaleMetricsState.addMany()` call, before the missing entries
  are saved via `MoodState.addMissingEntries()`. Each batch emits one notification instead
  of one per new tag/metric.
- Parsing/conversion helpers live in `features/settings/data/daylio-import.ts`
  (`parseDaylioCsv`, `daylioRowsToEntries`); the merge is
  `BackupService.importDaylioCsv(file)` → `MoodState.addMissingEntries()`.
- **Idempotent** — re-importing the same file adds nothing (all days already exist).

```ts
interface DaylioImportResult {
  totalDays: number;        // days in the CSV
  addedDays: number;        // days added (had no existing entry)
  skippedDays: number;      // days kept as-is (already existed)
  addedTags: number;        // new tags created in the activities group
  addedScaleMetrics: number; // new custom scale metrics created
}
```

The settings UI (`SettingsComponent`) only calls the service and shows confirmation
dialogs / feedback; it holds no data logic itself.
