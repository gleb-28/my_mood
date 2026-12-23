import { MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { Tag, TagGroup, TagWithStats } from '@features/tags/data/tag.models';
import {
  CalendarDay,
  HeatmapCell,
  HeatmapMonthLabel,
  HistoryRange,
  YearHeatmap,
} from './history.models';
import {
  daysInMonth,
  endOfMonth,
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
  const byDay = buildDayEntryMap(entries);

  for (const day of periodDays(date, range)) {
    const label = chartDayLabel(day, range);
    const latest = byDay.get(startOfDay(day));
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

/** Entries that fall within the local month of `month` (input order). */
export function filterEntriesByMonth(entries: MoodEntry[], month: Date): MoodEntry[] {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  return entries.filter((entry) => entry.timestamp >= start && entry.timestamp < end);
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

/** Entries within the active period (week / month / year) (input order). */
export function filterEntriesByPeriod(
  entries: MoodEntry[],
  date: Date,
  range: HistoryRange,
): MoodEntry[] {
  const { start, end } = periodBounds(date, range);
  return entries.filter((entry) => entry.timestamp >= start && entry.timestamp < end);
}

const dayEntryCache = new WeakMap<MoodEntry[], Map<number, MoodEntry>>();

/**
 * Map of local day-start timestamp -> latest entry logged that day.
 * Cached per entries array so every history builder fed the same period
 * entries shares a single pass over them.
 */
export function buildDayEntryMap(entries: MoodEntry[]): Map<number, MoodEntry> {
  let byDay = dayEntryCache.get(entries);
  if (!byDay) {
    byDay = new Map();
    for (const entry of entries) {
      const dayStart = startOfDay(new Date(entry.timestamp));
      const existing = byDay.get(dayStart);
      if (!existing || entry.timestamp >= existing.timestamp) {
        byDay.set(dayStart, entry);
      }
    }
    dayEntryCache.set(entries, byDay);
  }
  return byDay;
}

/** Latest entry logged on the given local day (by day start), if any. */
export function latestEntryForDay(entries: MoodEntry[], dayStart: number): MoodEntry | undefined {
  return buildDayEntryMap(entries).get(dayStart);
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

  const byDay = buildDayEntryMap(entries);
  const days: CalendarDay[] = [];
  for (let i = 0; i < offset; i++) {
    days.push({ date: null, day: 0, isToday: false });
  }

  for (let day = 1; day <= totalDays; day++) {
    const date = new Date(year, monthIndex, day);
    const latest = byDay.get(startOfDay(date));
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
  const byDay = buildDayEntryMap(entries);

  for (let i = 0; i < 7; i++) {
    const current = new Date(start);
    current.setDate(current.getDate() + i);
    const latest = byDay.get(startOfDay(current));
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
  const byDay = buildDayEntryMap(entries);

  for (const day of periodDays(date, range)) {
    const latest = byDay.get(startOfDay(day));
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

// -- YEAR VIEW --

const DAY_MS = 86_400_000;

/** Local start of the week containing `date`, honoring the configured week start. */
function startOfWeek(date: Date, weekStartDay: 0 | 1): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() - weekStartDay + 7) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

/** Every local calendar day of `year`, in chronological order. */
function daysOfYear(year: number): Date[] {
  const days: Date[] = [];
  const cursor = new Date(year, 0, 1);
  while (cursor.getFullYear() === year) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

/** Short localized month name for `date` (e.g. "jan"). */
function monthShortLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short' });
}

/**
 * Daily mood series for the whole year. Labels are month names on the first day of
 * each month and empty otherwise, so the graph shows every month on its x-axis.
 */
export function buildYearMoodSeries(
  entries: MoodEntry[],
  date: Date,
): {
  labels: string[];
  series: (number | null)[];
  points: { label: string; score: number; timestamp: number }[];
} {
  const labels: string[] = [];
  const series: (number | null)[] = [];
  const points: { label: string; score: number; timestamp: number }[] = [];
  const byDay = buildDayEntryMap(entries);

  for (const day of daysOfYear(date.getFullYear())) {
    const latest = byDay.get(startOfDay(day));
    labels.push(day.getDate() === 1 ? monthShortLabel(day) : '');
    series.push(latest ? latest.score : null);
    if (latest) {
      points.push({
        label: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        score: latest.score,
        timestamp: latest.timestamp,
      });
    }
  }

  return { labels, series, points };
}

/** Daily scale-metric series for the whole year (month labels on the first of each month). */
export function buildYearScaleMetricSeries(
  entries: MoodEntry[],
  date: Date,
  scaleMetric: ScaleMetric,
): { labels: string[]; series: (number | null)[] } {
  const labels: string[] = [];
  const series: (number | null)[] = [];
  const byDay = buildDayEntryMap(entries);

  for (const day of daysOfYear(date.getFullYear())) {
    const latest = byDay.get(startOfDay(day));
    labels.push(day.getDate() === 1 ? monthShortLabel(day) : '');
    series.push(
      latest?.scaleMetrics.find((x) => x.scaleMetricId === scaleMetric.id)?.value ?? null,
    );
  }

  return { labels, series };
}

export interface MonthlyMoodAverage {
  month: string;
  average: number | null;
  count: number;
}

/** Average daily mood per month for the year containing `date`. */
export function buildMonthlyAverageMood(entries: MoodEntry[], date: Date): MonthlyMoodAverage[] {
  const year = date.getFullYear();
  const { start, end } = periodBounds(date, 'year');
  const totals = new Array<number>(12).fill(0);
  const counts = new Array<number>(12).fill(0);

  for (const entry of entries) {
    if (entry.timestamp < start || entry.timestamp >= end) continue;
    const month = new Date(entry.timestamp).getMonth();
    totals[month] += entry.score;
    counts[month]++;
  }

  return Array.from({ length: 12 }, (_, month) => {
    const label = monthShortLabel(new Date(year, month, 1));
    const count = counts[month];
    if (count === 0) return { month: label, average: null, count: 0 };
    return { month: label, average: totals[month] / count, count };
  });
}

export interface WeekdayMoodAverage {
  day: string;
  average: number | null;
  count: number;
}

/** Average daily mood per weekday for the year containing `date`, ordered from weekStartDay. */
export function buildWeekdayAverageMood(
  entries: MoodEntry[],
  date: Date,
  weekStartDay: 0 | 1,
): WeekdayMoodAverage[] {
  const { start, end } = periodBounds(date, 'year');
  const totals = new Array<number>(7).fill(0);
  const counts = new Array<number>(7).fill(0);
  for (const entry of entries) {
    if (entry.timestamp < start || entry.timestamp >= end) continue;
    const weekday = new Date(entry.timestamp).getDay();
    totals[weekday] += entry.score;
    counts[weekday]++;
  }

  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 7 + i).toLocaleDateString(undefined, { weekday: 'short' }),
  );

  return Array.from({ length: 7 }, (_, i) => {
    const weekday = (weekStartDay + i) % 7;
    return {
      day: weekdayNames[weekday],
      average: counts[weekday] > 0 ? totals[weekday] / counts[weekday] : null,
      count: counts[weekday],
    };
  });
}

/** Counts `timestamps` per local month of `year`, indexed 0 (Jan) – 11 (Dec). */
export function monthlyCountsFromTimestamps(timestamps: number[], year: number): number[] {
  const counts = new Array<number>(12).fill(0);
  for (const timestamp of timestamps) {
    const date = new Date(timestamp);
    if (date.getFullYear() === year) counts[date.getMonth()]++;
  }
  return counts;
}

/** Completed check-in days per month of the year containing `date`. */
export function monthlyCheckInCounts(
  entries: MoodEntry[],
  date: Date,
  checkInId: string,
): number[] {
  const year = date.getFullYear();
  const counts = new Array<number>(12).fill(0);
  for (const entry of entries) {
    if (!entry.checkIns.includes(checkInId)) continue;
    const entryDate = new Date(entry.timestamp);
    if (entryDate.getFullYear() === year) counts[entryDate.getMonth()]++;
  }
  return counts;
}

/**
 * Builds the GitHub-style year mood heatmap: weeks are columns, weekdays are rows,
 * grouped under month labels. Days outside the year are omitted (cells stay empty).
 */
export function buildYearHeatmap(
  entries: MoodEntry[],
  date: Date,
  weekStartDay: 0 | 1,
): YearHeatmap {
  const year = date.getFullYear();
  const gridStart = startOfWeek(new Date(year, 0, 1), weekStartDay);
  const lastWeekStart = startOfWeek(new Date(year, 11, 31), weekStartDay);
  const weeks = Math.round((lastWeekStart.getTime() - gridStart.getTime()) / (DAY_MS * 7)) + 1;
  const today = new Date();
  const days: HeatmapCell[] = [];
  const byDay = buildDayEntryMap(entries);

  for (let week = 0; week < weeks; week++) {
    for (let weekday = 0; weekday < 7; weekday++) {
      const current = new Date(gridStart);
      current.setDate(current.getDate() + week * 7 + weekday);
      if (current.getFullYear() !== year) continue;

      const latest = byDay.get(startOfDay(current));
      days.push({
        date: current,
        day: current.getDate(),
        isToday: isSameDate(current, today),
        moodScore: latest?.score,
        week,
        weekday,
      });
    }
  }

  const monthLabels: HeatmapMonthLabel[] = [];
  for (let month = 0; month < 12; month++) {
    const first = new Date(year, month, 1);
    const startWeek = Math.round(
      (startOfWeek(first, weekStartDay).getTime() - gridStart.getTime()) / (DAY_MS * 7),
    );
    const nextFirst = new Date(year, month + 1, 1);
    const nextStartWeek =
      month === 11
        ? weeks
        : Math.round(
            (startOfWeek(nextFirst, weekStartDay).getTime() - gridStart.getTime()) / (DAY_MS * 7),
          );
    monthLabels.push({
      label: monthShortLabel(first),
      start: startWeek,
      span: Math.max(nextStartWeek - startWeek, 1),
    });
  }

  return { weeks, days, monthLabels, weekdays: weekdayLabels(weekStartDay) };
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
  const byDay = buildDayEntryMap(entries);

  for (const current of periodDays(date, range)) {
    const done = byDay.get(startOfDay(current))?.checkIns.includes(checkInId) ?? false;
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
  const knownTagIds = new Set(tags.map((tag) => tag.id));
  const datesByTag = new Map<string, number[]>();

  for (const entry of entries) {
    for (const tagId of new Set(entry.tags)) {
      if (!knownTagIds.has(tagId)) continue;
      let dates = datesByTag.get(tagId);
      if (!dates) {
        dates = [];
        datesByTag.set(tagId, dates);
      }
      dates.push(entry.timestamp);
    }
  }

  const tagsByGroup = new Map<string, Tag[]>();
  for (const tag of tags) {
    const groupTags = tagsByGroup.get(tag.groupId);
    if (groupTags) groupTags.push(tag);
    else tagsByGroup.set(tag.groupId, [tag]);
  }

  return groups.map((group) => {
    const stats: TagWithStats[] = (tagsByGroup.get(group.id) ?? []).map((tag) => {
      const dates = datesByTag.get(tag.id) ?? [];
      dates.sort((a, b) => a - b);
      return { ...tag, count: dates.length, dates };
    });
    stats.sort((a, b) => b.count - a.count);
    return { group, tags: stats };
  });
}
