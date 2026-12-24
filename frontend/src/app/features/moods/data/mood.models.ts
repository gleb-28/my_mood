import { ScaleMetricValue } from '@features/scale-metrics/data/scale-metrics.models';
import { SyncInput, SyncMeta } from '@core/data/sync.models';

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
  timestamp: number; // The day this entry represents (start of day 00:00:00)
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
