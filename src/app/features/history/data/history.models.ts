import { MoodScore } from '@features/moods/data/mood.models';

/** A single cell in the history calendar grid. */
export interface CalendarDay {
  date: Date | null;
  day: number;
  isToday: boolean;
  moodScore?: MoodScore;
}

/** Time span shown on the History page. */
export type HistoryRange = 'week' | 'month' | 'year';

export const HISTORY_RANGES: readonly { id: HistoryRange; label: string }[] = [
  { id: 'week', label: 'week' },
  { id: 'month', label: 'month' },
  { id: 'year', label: 'year' },
];

// UI-only storage key for expanded/collapsed graph panels.
export const EXPANDED_GRAPHS_STORAGE_KEY = 'my_mood_expanded_graphs';
