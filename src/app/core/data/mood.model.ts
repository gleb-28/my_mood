export type MoodScore = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry {
  id: string; // UUID
  timestamp: number; // The day this entry represents (start of day 00:00:00)
  loggedAt?: number; // When the entry was actually saved/created
  score: MoodScore;
  note?: string; // Optional short text
  metrics: UserMetric[];
}

// The Definition (What the user creates in Settings)
export interface UserMetricDefinition {
  id: string;
  label: string;
  min: number;
  max: number;
  icon: string; // Material icon name OR emoji
  color: string;
  isPreset: boolean;
  isEmoji: boolean; // True if 'icon' field contains an emoji
}

// The Instance (What is saved inside a MoodEntry)
export interface UserMetric {
  definitionId: string; // Unique identifier for the metric type (e.g., 'stress', 'sleep'), links back to the definition
  label: string; // What the user named it (e.g., 'Stress Level')
  value: number; // The value they selected
  min: number;
  max: number;
  icon: string;
  color: string;
  isEmoji: boolean;
}

// The 5-point emoji scale mapping
export const MOOD_SCALE = {
  1: { icon: 'mood_bad', color: 'var(--mood-1)', label: 'Terrible' },
  2: { icon: 'sentiment_dissatisfied', color: 'var(--mood-2)', label: 'Bad' },
  3: { icon: 'sentiment_neutral', color: 'var(--mood-3)', label: 'Okay' },
  4: { icon: 'sentiment_satisfied', color: 'var(--mood-4)', label: 'Good' },
  5: { icon: 'sentiment_very_satisfied', color: 'var(--mood-5)', label: 'Great' },
} as const;
