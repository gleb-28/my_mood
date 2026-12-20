import { MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { Tag, TagGroup, TagWithStats } from '@features/tags/data/tag.models';
import { CalendarDay, HistoryRange } from './history.models';
import {
  daysInMonth,
  endOfMonth,
  isOnDay,
  isSameDate,
  startOfDay,
  startOfMonth,
} from '@shared/helpers/date.helpers';
import { startOfWeekMonday } from './history-route.utils';

/** Dates for the days of the period containing `date`. */
function periodDays(date: Date, range: HistoryRange): Date[] {
  if (range === 'week') {
    const start = startOfWeekMonday(date);
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start);
      day.setDate(day.getDate() + i);
      return day;
    });
  }
  if (range === 'year') {
    const year = date.getFullYear();
    return Array.from({ length: 12 }, (_, i) => new Date(year, i, 1));
  }
  const year = date.getFullYear();
  const month = date.getMonth();
  return Array.from({ length: daysInMonth(date) }, (_, i) => new Date(year, month, i + 1));
}

/** Short label for a day within the active period (used by day strips). */
function periodDayLabel(day: Date, range: HistoryRange): string {
  if (range === 'month') return String(day.getDate());
  return day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** X-axis label for a graph day: day number for week/month, month name for year. */
function chartDayLabel(day: Date, range: HistoryRange): string {
  if (range === 'year') return day.toLocaleDateString(undefined, { month: 'short' });
  return String(day.getDate());
}

/** Latest entry logged on each day, with the label used by the active period. */
function periodSeries(
  entries: MoodEntry[],
  date: Date,
  range: HistoryRange,
): {
  labels: string[];
  series: (number | null)[];
  points: { label: string; score: number; timestamp: number }[];
} {
  const labels: string[] = [];
  const series: (number | null)[] = [];
  const points: { label: string; score: number; timestamp: number }[] = [];

  for (const day of periodDays(date, range)) {
    const label = chartDayLabel(day, range);
    const latest = latestEntryForDay(entries, startOfDay(day));
    labels.push(label);
    series.push(latest ? latest.score : null);
    if (latest) points.push({ label, score: latest.score, timestamp: latest.timestamp });
  }

  // Weeks always show all seven days; months trim to the days that have data.
  if (range === 'week') return { labels, series, points };

  const trimmed = trimSeries(labels, series);
  return {
    labels: trimmed.labels,
    series: trimmed.series,
    points: points.filter((p) => trimmed.labels.includes(p.label)),
  };
}

/** Entries that fall within the local month of `month`, newest first. */
export function filterEntriesByMonth(entries: MoodEntry[], month: Date): MoodEntry[] {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  return entries
    .filter((entry) => entry.timestamp >= start && entry.timestamp < end)
    .sort((a, b) => b.timestamp - a.timestamp);
}

/** Start/end (exclusive) timestamps for the period containing `date`. */
export function periodBounds(date: Date, range: HistoryRange): { start: number; end: number } {
  if (range === 'week') {
    const start = startOfWeekMonday(date);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start: startOfDay(start), end: startOfDay(end) };
  }
  if (range === 'year') {
    const year = date.getFullYear();
    return {
      start: new Date(year, 0, 1).getTime(),
      end: new Date(year + 1, 0, 1).getTime(),
    };
  }
  return { start: startOfMonth(date), end: endOfMonth(date) };
}

/** Entries within the active period (week / month / year), newest first. */
export function filterEntriesByPeriod(
  entries: MoodEntry[],
  date: Date,
  range: HistoryRange,
): MoodEntry[] {
  const { start, end } = periodBounds(date, range);
  return entries
    .filter((entry) => entry.timestamp >= start && entry.timestamp < end)
    .sort((a, b) => b.timestamp - a.timestamp);
}

/** Latest entry logged on the given local day (by day start), if any. */
export function latestEntryForDay(entries: MoodEntry[], dayStart: number): MoodEntry | undefined {
  const dayEntries = entries.filter((entry) => isOnDay(entry.timestamp, dayStart));
  return dayEntries.length > 0 ? dayEntries[dayEntries.length - 1] : undefined;
}

/** Builds the calendar grid (leading empty cells + each day of the month). */
export function buildCalendarDays(
  month: Date,
  entries: MoodEntry[],
  weekStartDay: 0 | 1,
): CalendarDay[] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const today = new Date();
  const firstDay = new Date(year, monthIndex, 1);
  const totalDays = daysInMonth(month);
  const offset = (firstDay.getDay() - weekStartDay + 7) % 7;

  const days: CalendarDay[] = [];
  for (let i = 0; i < offset; i++) {
    days.push({ date: null, day: 0, isToday: false });
  }

  for (let day = 1; day <= totalDays; day++) {
    const date = new Date(year, monthIndex, day);
    const latest = latestEntryForDay(entries, startOfDay(date));
    days.push({
      date,
      day,
      isToday: isSameDate(date, today),
      moodScore: latest?.score,
    });
  }

  return days;
}

/** Builds the seven calendar cells for the week containing `date`. */
export function buildWeekDays(
  date: Date,
  entries: MoodEntry[],
  _weekStartDay: 0 | 1 = 1,
): CalendarDay[] {
  // History week routes are Monday-based (see startOfWeekMonday), so the cells
  // always cover Monday–Sunday. The header for the week view uses Monday-first labels.
  const start = startOfWeekMonday(date);
  const today = new Date();
  const days: CalendarDay[] = [];

  for (let i = 0; i < 7; i++) {
    const current = new Date(start);
    current.setDate(current.getDate() + i);
    const latest = latestEntryForDay(entries, startOfDay(current));
    days.push({
      date: current,
      day: current.getDate(),
      isToday: isSameDate(current, today),
      moodScore: latest?.score,
    });
  }
  return days;
}

/**
 * Builds the calendar cells for the active range. Week renders a single Monday–Sunday
 * week; month renders the month grid. (Year grid is the next iteration.)
 */
export function buildPeriodCalendarDays(
  date: Date,
  entries: MoodEntry[],
  weekStartDay: 0 | 1,
  range: HistoryRange = 'month',
): CalendarDay[] {
  if (range === 'week') return buildWeekDays(date, entries, weekStartDay);
  return buildCalendarDays(date, entries, weekStartDay);
}

/** Weekday labels rotated so the week starts on `weekStartDay`. */
export function weekdayLabels(weekStartDay: 0 | 1): string[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return [...days.slice(weekStartDay), ...days.slice(0, weekStartDay)];
}

/** Weekday labels for the active range; week routes are Monday-based, so Monday-first. */
export function weekdayLabelsForRange(range: HistoryRange, weekStartDay: 0 | 1): string[] {
  return weekdayLabels(range === 'week' ? 1 : weekStartDay);
}

/** Mood score counts for the given entries. */
export function moodCounts(entries: MoodEntry[]): Record<MoodScore, number> {
  const counts: Record<MoodScore, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const entry of entries) counts[entry.score]++;
  return counts;
}

/** Whole-number percentage of a score within a counts map. */
export function countPercentage(counts: Record<MoodScore, number>, score: MoodScore): string {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (total === 0) return '0';
  return Math.round((counts[score] / total) * 100).toString();
}

/** Day / score pairs for the mood chart, trimmed to the data range. */
export function buildMoodSeries(
  entries: MoodEntry[],
  date: Date,
  range: HistoryRange = 'month',
): {
  labels: string[];
  series: (number | null)[];
  points: { label: string; score: number; timestamp: number }[];
} {
  return periodSeries(entries, date, range);
}

/** Day / scale-metric-value pairs for a scale metric chart, trimmed to the data range. */
export function buildScaleMetricSeries(
  entries: MoodEntry[],
  date: Date,
  scaleMetric: ScaleMetric,
  range: HistoryRange = 'month',
): { labels: string[]; series: (number | null)[] } {
  const labels: string[] = [];
  const series: (number | null)[] = [];

  for (const day of periodDays(date, range)) {
    const latest = latestEntryForDay(entries, startOfDay(day));
    labels.push(chartDayLabel(day, range));
    const value =
      latest?.scaleMetrics.find((x) => x.scaleMetricId === scaleMetric.id)?.value ?? null;
    series.push(value);
  }

  if (range === 'week') return { labels, series };
  return trimSeries(labels, series);
}

/** Trims leading/trailing empty (null) slots to the range that has data. */
function trimSeries(
  labels: string[],
  series: (number | null)[],
): { labels: string[]; series: (number | null)[] } {
  const firstIndex = series.findIndex((s) => s !== null);
  if (firstIndex === -1) return { labels: [], series: [] };

  let lastIndex = -1;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i] !== null) {
      lastIndex = i;
      break;
    }
  }

  return {
    labels: labels.slice(firstIndex, lastIndex + 1),
    series: series.slice(firstIndex, lastIndex + 1),
  };
}

/** A completed check-in day rendered in the day strip. */
export interface CompletedDay {
  label: string;
  isToday: boolean;
}

/** Days where the check-in was ticked within the active period. */
export function checkInCompletedDays(
  entries: MoodEntry[],
  date: Date,
  checkInId: string,
  range: HistoryRange = 'month',
): CompletedDay[] {
  const completed: CompletedDay[] = [];
  const today = new Date();

  for (const current of periodDays(date, range)) {
    const dayStart = startOfDay(current);
    const done = entries.some(
      (e) => isOnDay(e.timestamp, dayStart) && e.checkIns.includes(checkInId),
    );
    if (done) {
      completed.push({
        label: periodDayLabel(current, range),
        isToday: isSameDate(current, today),
      });
    }
  }
  return completed;
}

/** Tag usage counts + dates, grouped by tag group. */
export function buildTagStats(
  entries: MoodEntry[],
  groups: TagGroup[],
  tags: Tag[],
): { group: TagGroup; tags: TagWithStats[] }[] {
  return groups.map((group) => {
    const groupTags = tags.filter((t) => t.groupId === group.id);
    const stats: TagWithStats[] = groupTags.map((tag) => {
      const used = entries.filter((e) => e.tags.includes(tag.id));
      return {
        ...tag,
        count: used.length,
        dates: used.map((e) => e.timestamp).sort((a, b) => a - b),
      };
    });
    stats.sort((a, b) => b.count - a.count);
    return { group, tags: stats };
  });
}
