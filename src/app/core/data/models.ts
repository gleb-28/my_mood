// -- APP SETTINGS --

export interface AppSettings {
  weekStartDay: 0 | 1; // 0 = Sunday, 1 = Monday
}

export interface CalendarDay {
  date: Date | null;
  day: number;
  isToday: boolean;
  moodScore?: MoodScore;
}

export const APP_SETTINGS_STORAGE_KEY = 'mood_tracker_app_settings';

export const EXPANDED_GRAPHS_STORAGE_KEY = 'mood_tracker_expanded_graphs';

// -- MOOD --

export type MoodScore = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry {
  id: string; // UUID
  timestamp: number; // The day this entry represents (start of day 00:00:00)
  loggedAt: number; // When the entry was actually saved/created
  score: MoodScore;
  note: string; // Optional short text
  metrics: UserMetric[];
  checkIns: CheckIn[];
  tags: string[]; // Array of Tag IDs
}

// The 5-point emoji scale mapping
export const MOOD_SCALE = {
  1: { icon: 'mood_bad', color: 'var(--mood-1)', label: 'Terrible' },
  2: { icon: 'sentiment_dissatisfied', color: 'var(--mood-2)', label: 'Bad' },
  3: { icon: 'sentiment_neutral', color: 'var(--mood-3)', label: 'Okay' },
  4: { icon: 'sentiment_satisfied', color: 'var(--mood-4)', label: 'Good' },
  5: { icon: 'sentiment_very_satisfied', color: 'var(--mood-5)', label: 'Great' },
} as const;

// -- SCALE METRICS --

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

export const METRIC_PRESETS: UserMetricDefinition[] = [
  {
    id: 'preset-stress',
    label: 'Stress',
    min: 1,
    max: 10,
    icon: 'waves',
    color: '#D9361E',
    isPreset: true,
    isEmoji: false,
  },
  {
    id: 'preset-energy',
    label: 'energy',
    min: 1,
    max: 10,
    icon: 'bolt',
    color: '#F2A900',
    isPreset: true,
    isEmoji: false,
  },
];

export const CUSTOM_METRIC_COLORS = [
  '#E65747',
  '#f97316',
  '#FF9808',
  '#637545',
  '#4ADD82',
  '#123458',
  '#9FA0FF',
  '#6061B6',
  '#FF6082',
  '#3A506B',
];

export const METRIC_TRACKER_STORAGE_KEY = 'mood_tracker_metric_definitions';

// -- CHECK-IN METRICS (TOGGLE) --

// 1. The Definition (What the user creates in Settings)
export interface CheckInDefinition {
  id: string;
  label: string;
  icon: string;
  isEmoji: boolean;
  color: string;
}

// 2. The Instance (What is saved inside a MoodEntry)
export interface CheckIn {
  definitionId: string;
  label: string;
  icon: string;
  isEmoji: boolean;
  color: string;
}

export const CHECK_INS_COLORS = [
  '#E65747',
  '#f97316',
  '#FF9808',
  '#637545',
  '#4ADD82',
  '#123458',
  '#9FA0FF',
  '#6061B6',
  '#FF6082',
  '#3A506B',
];

export const CHECK_IN_STORAGE_KEY = 'mood_tracker_checkin_definitions';

// -- TAG GROUPS --

export interface TagGroup {
  id: string;
  label: string;
  order: number;
  color: string;
}

export interface Tag {
  id: string;
  label: string;
  groupId: string; // Which group this tag belongs to
}

export interface TagWithStats extends Tag {
  count: number;
  dates: number[]; // timestamps
}

export const TAG_GROUP_COLORS = [
  '#b03426',
  '#d1600f',
  '#d37f08',
  '#637545',
  '#2ca85b',
  '#9FA0FF',
  '#6061B6',
  '#bf3956',
  '#123458',
];

export const TAGS_STORAGE_KEY = 'mood_tracker_tags';
export const TAG_GROUPS_STORAGE_KEY = 'mood_tracker_tag_groups';
export const EXPANDED_TAGS_STORAGE_KEY = 'mood_tracker_expanded_tags';
