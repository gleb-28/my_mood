export interface MoodEntry {
  id: string;           // UUID
  timestamp: number;    // Unix epoch in milliseconds
  score: 1 | 2 | 3 | 4 | 5;
  note?: string;        // Optional short text
}

// The 5-point emoji scale mapping
export const MOOD_SCALE = {
  1: { emoji: '😢', color: 'var(--mood-1)', label: 'Terrible' },
  2: { emoji: '😕', color: 'var(--mood-2)', label: 'Bad' },
  3: { emoji: '😐', color: 'var(--mood-3)', label: 'Okay' },
  4: { emoji: '😊', color: 'var(--mood-4)', label: 'Good' },
  5: { emoji: '😄', color: 'var(--mood-5)', label: 'Great' }
} as const;
