import { ScaleMetricValue } from '@features/scale-metrics/data/scale-metrics.models';
import { SyncInput, SyncMeta } from '@core/data/sync.models';
import { startOfDay } from '@shared/helpers/date.helpers';

// -- MOOD SCALE --

export type MoodScore = 1 | 2 | 3 | 4 | 5;

// The 5-point emoji scale mapping
export const MOOD_SCALE = {
  1: { icon: 'mood_bad', color: 'var(--mood-1)', label: 'Terrible' },
  2: { icon: 'sentiment_dissatisfied', color: 'var(--mood-2)', label: 'Bad' },
  3: { icon: 'sentiment_neutral', color: 'var(--mood-3)', label: 'Okay' },
  4: { icon: 'sentiment_satisfied', color: 'var(--mood-4)', label: 'Good' },
  5: { icon: 'sentiment_very_satisfied', color: 'var(--mood-5)', label: 'Great' },
} as const;

/** All mood scores ordered from worst to best. */
export const MOOD_SCORES = [1, 2, 3, 4, 5] as const;

/** Closest mood score for an average mood value (1–5). */
export function moodScoreForAverage(average: number): MoodScore {
  return average >= 4.5 ? 5 : average >= 3.5 ? 4 : average >= 2.5 ? 3 : average >= 1.5 ? 2 : 1;
}

/** Mood color for an average mood value (1–5). */
export function moodColorForAverage(average: number): string {
  return MOOD_SCALE[moodScoreForAverage(average)].color;
}

// -- MOOD ENTRY --

// Entries store only values; labels/icons/colors live in user settings.
export interface MoodEntry extends SyncMeta {
  id: string; // UUID
  /**
   * Canonical local calendar day (`YYYY-MM-DD`) this entry belongs to.
   * Unlike `timestamp`, this is timezone-independent and stays the same when
   * synced between devices in different timezones.
   */
  day?: string;
  timestamp: number; // Local start of day (00:00:00) for `day` on this device
  loggedAt: number; // When the entry was actually saved/created
  score: MoodScore;
  note: string; // Optional short text
  scaleMetrics: ScaleMetricValue[];
  checkIns: string[]; // Check-in setting IDs
  tags: string[]; // Tag IDs
  /**
   * True for entries brought in from an external source (e.g. a Daylio CSV import).
   * Shown as "imported" instead of a log time on the mood card.
   */
  imported?: boolean;
}

/** A new or edited mood entry before the repository stamps sync metadata. */
export type MoodEntryInput = SyncInput<MoodEntry>;

/** Formats a Date (or epoch ms) as a local calendar day key `YYYY-MM-DD`. */
export function formatDayKey(value: Date | number = new Date()): string {
  const date = typeof value === 'number' ? new Date(value) : value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses a `YYYY-MM-DD` day key into a local start-of-day Date, or null if invalid. */
export function parseDayKey(day: unknown): Date | null {
  if (typeof day !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const dayOfMonth = Number(match[3]);
  const date = new Date(year, month - 1, dayOfMonth);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== dayOfMonth
  ) {
    return null;
  }
  return date;
}

/** Timezone-independent calendar day key for an entry (legacy records derive it locally). */
export function moodDayKey(entry: Pick<MoodEntry, 'timestamp' | 'day'>): string {
  const date = parseDayKey(entry.day);
  return date ? formatDayKey(date) : formatDayKey(entry.timestamp);
}

/**
 * Normalizes an entry so its canonical `day` is set and its numeric
 * `timestamp` is the local start of that same day. This is what keeps an
 * entry on the same calendar day after syncing across timezones.
 */
export function normalizeMoodEntry<T extends Pick<MoodEntry, 'timestamp' | 'day'>>(
  entry: T,
): T & { day: string; timestamp: number } {
  const date = parseDayKey(entry.day) ?? new Date(entry.timestamp);
  const day = formatDayKey(date);
  const timestamp = startOfDay(date);
  if (entry.day === day && entry.timestamp === timestamp) {
    return entry as T & { day: string; timestamp: number };
  }
  return { ...entry, day, timestamp };
}
