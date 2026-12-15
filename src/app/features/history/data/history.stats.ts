import { MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { Tag, TagGroup, TagWithStats } from '@features/tags/data/tag.models';
import { CalendarDay } from './history.models';
import {
  daysInMonth,
  endOfMonth,
  isOnDay,
  isSameDate,
  startOfDay,
  startOfMonth,
} from '@shared/helpers/date.helpers';

/** Entries that fall within the local month of `month`, newest first. */
export function filterEntriesByMonth(entries: MoodEntry[], month: Date): MoodEntry[] {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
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

/** Weekday labels rotated so the week starts on `weekStartDay`. */
export function weekdayLabels(weekStartDay: 0 | 1): string[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return [...days.slice(weekStartDay), ...days.slice(0, weekStartDay)];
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

/** Day-of-month / score pairs for the mood chart, trimmed to the data range. */
export function buildMoodSeries(
  entries: MoodEntry[],
  month: Date,
): {
  labels: string[];
  series: (number | null)[];
  points: { day: number; score: number; timestamp: number }[];
} {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const totalDays = daysInMonth(month);

  const labels: string[] = [];
  const series: (number | null)[] = [];
  const points: { day: number; score: number; timestamp: number }[] = [];

  for (let day = 1; day <= totalDays; day++) {
    const dayStart = startOfDay(new Date(year, monthIndex, day));
    const latest = latestEntryForDay(entries, dayStart);
    labels.push(String(day));
    series.push(latest ? latest.score : null);
    if (latest) points.push({ day, score: latest.score, timestamp: latest.timestamp });
  }

  const { labels: trimmedLabels, series: trimmedSeries } = trimSeries(labels, series);
  return { labels: trimmedLabels, series: trimmedSeries, points };
}

/** Day-of-month / scale-metric-value pairs for a scale metric chart, trimmed to the data range. */
export function buildScaleMetricSeries(
  entries: MoodEntry[],
  month: Date,
  scaleMetric: ScaleMetric,
): { labels: string[]; series: (number | null)[] } {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const totalDays = daysInMonth(month);

  const labels: string[] = [];
  const series: (number | null)[] = [];

  for (let day = 1; day <= totalDays; day++) {
    const dayStart = startOfDay(new Date(year, monthIndex, day));
    const latest = latestEntryForDay(entries, dayStart);
    labels.push(String(day));
    const value =
      latest?.scaleMetrics.find((x) => x.scaleMetricId === scaleMetric.id)?.value ?? null;
    series.push(value);
  }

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

/** Day numbers in `month` where the check-in was ticked. */
export function checkInCompletedDays(
  entries: MoodEntry[],
  month: Date,
  checkInId: string,
): number[] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const totalDays = daysInMonth(month);
  const completed: number[] = [];

  for (let day = 1; day <= totalDays; day++) {
    const dayStart = startOfDay(new Date(year, monthIndex, day));
    const done = entries.some(
      (e) => isOnDay(e.timestamp, dayStart) && e.checkIns.includes(checkInId),
    );
    if (done) completed.push(day);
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
