import { MoodScore } from '@features/moods/data/mood.models';

/** A single cell in the history calendar grid. */
export interface CalendarDay {
  date: Date | null;
  day: number;
  isToday: boolean;
  moodScore?: MoodScore;
}

// UI-only storage key for expanded/collapsed graph panels.
export const EXPANDED_GRAPHS_STORAGE_KEY = 'my_mood_expanded_graphs';
