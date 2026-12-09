export type MoodScore = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry {
  id: string; // UUID
  timestamp: number; // The day this entry represents (start of day 00:00:00)
  loggedAt?: number; // When the entry was actually saved/created
  score: MoodScore;
  note?: string; // Optional short text
}

// The 5-point emoji scale mapping
export const MOOD_SCALE = {
  1: { icon: 'mood_bad', color: 'var(--mood-1)', label: 'Terrible' },
  2: { icon: 'sentiment_dissatisfied', color: 'var(--mood-2)', label: 'Bad' },
  3: { icon: 'sentiment_neutral', color: 'var(--mood-3)', label: 'Okay' },
  4: { icon: 'sentiment_satisfied', color: 'var(--mood-4)', label: 'Good' },
  5: { icon: 'sentiment_very_satisfied', color: 'var(--mood-5)', label: 'Great' },
} as const;
