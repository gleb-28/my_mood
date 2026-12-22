import { MoodScore } from '@features/moods/data/mood.models';

/** A single cell in the history calendar grid. */
export interface CalendarDay {
  date: Date | null;
  day: number;
  isToday: boolean;
  moodScore?: MoodScore;
}

/** One day cell in the year mood heatmap (column = week, row = weekday). */
export interface HeatmapCell extends CalendarDay {
  date: Date;
  week: number;
  weekday: number;
}

/** Month label rendered above the heatmap, spanning the weeks of that month. */
export interface HeatmapMonthLabel {
  label: string;
  start: number;
  span: number;
}

/** Everything the year mood heatmap needs to render. */
export interface YearHeatmap {
  weeks: number;
  days: HeatmapCell[];
  monthLabels: HeatmapMonthLabel[];
  weekdays: string[];
}

/** Time span shown on the History page. */
export type HistoryRange = 'week' | 'month' | 'year';

/** One selectable period in the history period picker. */
export interface HistoryPeriodOption {
  /** Canonical route param, also used for deduplication and selection matching. */
  key: string;
  /** Normalized period anchor date (Monday / 1st of month / Jan 1). */
  date: Date;
  label: string;
}

export const HISTORY_RANGES: readonly { id: HistoryRange; label: string }[] = [
  { id: 'week', label: 'week' },
  { id: 'month', label: 'month' },
  { id: 'year', label: 'year' },
];

// UI-only storage key for expanded/collapsed graph panels.
export const EXPANDED_GRAPHS_STORAGE_KEY = 'my_mood_expanded_graphs';

/** Heatmap arrangement: GitHub-style weeks × weekdays or months × dates. */
export type HeatmapLayout = 'weeks' | 'months';

// UI-only storage key for the heatmap layout choice.
export const HEATMAP_LAYOUT_STORAGE_KEY = 'my_mood_heatmap_layout';
