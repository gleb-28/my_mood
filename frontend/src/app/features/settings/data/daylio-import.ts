import { MoodEntryInput, MoodScore, formatDayKey } from '@features/moods/data/mood.models';
import { startOfDay } from '@shared/helpers/date.helpers';

/** One scale value parsed from Daylio's `scales` cell. */
export interface DaylioScale {
  name: string;
  value: number;
  /** Top of a rating scale (`value/max`), when Daylio wrote one. */
  max?: number;
}

/** One parsed Daylio row (before it becomes a MoodEntry). */
export interface DaylioRow {
  /** Local start-of-day timestamp of the entry day. */
  day: number;
  /** Parsed log time on that day (ms epoch), when the CSV provided one. */
  loggedAt: number;
  score: MoodScore;
  activities: string[];
  scales: DaylioScale[];
  noteTitle: string;
  note: string;
}

/**
 * Minimal RFC-4180 CSV parser: handles quoted fields, doubled quotes and
 * embedded commas/newlines (Daylio notes are free text).
 */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  // Strip a UTF-8 BOM if present.
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      // ignore CR; the following LF ends the row
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  // Last row without a trailing newline.
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

/**
 * Daylio's default mood names (1 = awful … 5 = rad). Daylio lets users rename
 * moods, so the common synonyms are accepted too; matching is case-insensitive.
 */
const MOOD_NAME_TO_SCORE: Record<string, MoodScore> = {
  awful: 1,
  terrible: 1,
  bad: 2,
  poor: 2,
  meh: 3,
  okay: 3,
  ok: 3,
  neutral: 3,
  good: 4,
  great: 5,
  rad: 5,
};

function parseMoodScore(raw: string): MoodScore | undefined {
  const key = raw.trim().toLowerCase();
  if (key in MOOD_NAME_TO_SCORE) return MOOD_NAME_TO_SCORE[key];

  // A plain numeric score (1-5) is accepted as a fallback.
  const num = Number(key);
  if (Number.isInteger(num) && num >= 1 && num <= 5) return num as MoodScore;

  return undefined;
}

/**
 * Parses one Daylio scale item from the `scales` cell, e.g.
 * `Stress: 7/10`, `Energy: High (8/10)`, `Weight: 72.5`.
 */
function parseScaleItem(raw: string): DaylioScale | undefined {
  const text = raw.trim();
  if (!text) return undefined;

  const colon = text.indexOf(':');
  if (colon <= 0) return undefined;

  const name = text.slice(0, colon).trim();
  const rest = text.slice(colon + 1).trim();
  if (!name || !rest) return undefined;

  // Rating: optional worded step, optional parentheses, `value/max`, optional
  // trailing word (e.g. `Pain: Mild 2/5`, `Energy: High (4/5)`, `Pain: 5/5 None`).
  const rating = /^(?:.*?\s)?\(?\s*(-?\d+(?:[.,]\d+)?)\s*\/\s*(\d+)\s*\)?(?:\s+\D.*)?$/.exec(rest);
  if (rating) {
    const value = Number(rating[1].replace(',', '.'));
    const max = Number(rating[2]);
    if (Number.isFinite(value) && max > 0 && value >= 0 && value <= max) {
      return { name, value, max };
    }
  }

  // Plain number scale (e.g. energy/stress 1-10, weight).
  const number = /^(-?\d+(?:[.,]\d+)?)$/.exec(rest);
  if (number) {
    const value = Number(number[1].replace(',', '.'));
    if (Number.isFinite(value)) return { name, value };
  }

  return undefined;
}

/** Parses Daylio's `scales` cell (` | `-separated scale items). */
function parseScales(raw: string): DaylioScale[] {
  if (!raw.trim()) return [];
  const byName = new Map<string, DaylioScale>();
  for (const item of raw.split('|')) {
    const scale = parseScaleItem(item);
    if (scale) byName.set(scale.name.toLowerCase(), scale);
  }
  return [...byName.values()];
}

/** Formats a Daylio row's title + note as `title: note` (or just the note). */
function formatNote(title: string, note: string): string {
  const cleanTitle = title.trim();
  const cleanNote = note.trim();
  if (cleanTitle && cleanNote) return `${cleanTitle}: ${cleanNote}`;
  return cleanNote || cleanTitle;
}

/** Parses Daylio's `time` cell: tries 12h (`1:30 PM`) then 24h (`13:30`). */
function parseTime(raw: string): { hours: number; minutes: number } | null {
  const text = raw.trim();
  if (!text) return null;

  let match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(text);
  if (match) {
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const isPm = match[3].toUpperCase() === 'PM';
    if (hours === 12) hours = 0;
    if (isPm) hours += 12;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return { hours, minutes };
  }

  match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (match) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return { hours, minutes };
  }

  return null;
}

/** Parses `YYYY-MM-DD` (Daylio's `full_date`) as a local date. */
function parseDay(raw: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return startOfDay(date);
}

/**
 * Parses the raw text of a Daylio CSV export into rows.
 *
 * Expected header (order-independent, case-insensitive):
 * `full_date,date,weekday,time,mood,activities,scales,note_title,note`
 * (`scales` is optional for older exports).
 * Only `full_date` and `mood` are required for a usable row; missing
 * `activities`/`scales`/`note_title`/`note` cells are treated as empty.
 *
 * Throws if the file doesn't look like a Daylio export.
 */
export function parseDaylioCsv(text: string): DaylioRow[] {
  const rows = parseCsv(text).filter((r) => r.some((cell) => cell.trim() !== ''));
  if (rows.length === 0) throw new Error('Empty CSV');

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);

  const dateIdx = col('full_date') !== -1 ? col('full_date') : col('date');
  const moodIdx = col('mood');
  const timeIdx = col('time');
  const activitiesIdx = col('activities');
  const scalesIdx = col('scales');
  const noteTitleIdx = col('note_title');
  const noteIdx = col('note');

  if (dateIdx === -1 || moodIdx === -1) {
    throw new Error('Not a Daylio CSV export');
  }

  const result: DaylioRow[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const day = parseDay(row[dateIdx] ?? '');
    if (day === null) continue;

    const score = parseMoodScore(row[moodIdx] ?? '');
    if (score === undefined) continue;

    const time = timeIdx !== -1 ? parseTime(row[timeIdx] ?? '') : null;
    const loggedAt = time
      ? new Date(day + time.hours * 3_600_000 + time.minutes * 60_000).getTime()
      : day;

    const activitiesCell = activitiesIdx !== -1 ? (row[activitiesIdx] ?? '').trim() : '';
    const activities = activitiesCell
      ? activitiesCell
          .split(' | ')
          .map((a) => a.trim())
          .filter(Boolean)
      : [];

    const scalesCell = scalesIdx !== -1 ? (row[scalesIdx] ?? '').trim() : '';
    const scales = parseScales(scalesCell);

    const noteTitle = noteTitleIdx !== -1 ? (row[noteTitleIdx] ?? '').trim() : '';
    const note = noteIdx !== -1 ? (row[noteIdx] ?? '').trim() : '';

    result.push({ day, loggedAt, score, activities, scales, noteTitle, note });
  }

  return result;
}

/**
 * A converted Daylio day, ready to be merged into my_mood.
 *
 * Daylio allows several moods per day; we keep **one entry per day** (our model
 * guarantees that). Multiple rows for the same day are collapsed into one:
 * the first row's score/time win, activities are merged, and notes are joined.
 */
export interface DaylioEntry {
  entry: MoodEntryInput;
  /** Daylio activity labels for this day (mapped to tags by the importer). */
  activities: string[];
  /** Daylio scale values for this day (mapped to scale metrics by the importer). */
  scales: DaylioScale[];
}

/** Collapses Daylio rows into at most one entry per calendar day. */
export function daylioRowsToEntries(rows: DaylioRow[], newId: () => string): DaylioEntry[] {
  const byDay = new Map<number, DaylioRow[]>();
  for (const row of rows) {
    const list = byDay.get(row.day);
    if (list) list.push(row);
    else byDay.set(row.day, [row]);
  }

  const result: DaylioEntry[] = [];
  for (const [, dayRows] of byDay) {
    // Sort by log time so the "first" row of the day is deterministic.
    const sorted = [...dayRows].sort((a, b) => a.loggedAt - b.loggedAt);
    const first = sorted[0];

    const activityByName = new Map<string, string>();
    for (const row of sorted) {
      for (const activity of row.activities) {
        const key = activity.trim().toLowerCase();
        if (key && !activityByName.has(key)) activityByName.set(key, activity.trim());
      }
    }
    const activities = [...activityByName.values()];

    const scalesByName = new Map<string, DaylioScale>();
    for (const row of sorted) {
      for (const scale of row.scales) scalesByName.set(scale.name.trim().toLowerCase(), scale);
    }
    const scales = [...scalesByName.values()];

    const notes = [
      ...new Set(sorted.map((r) => formatNote(r.noteTitle, r.note)).filter((n) => n.length > 0)),
    ];

    result.push({
      activities,
      scales,
      entry: {
        id: newId(),
        day: formatDayKey(first.day),
        timestamp: first.day,
        loggedAt: first.loggedAt,
        score: first.score,
        note: notes.join('\n'),
        scaleMetrics: [],
        checkIns: [],
        tags: [],
        imported: true,
      },
    });
  }

  return result.sort((a, b) => a.entry.timestamp - b.entry.timestamp);
}
