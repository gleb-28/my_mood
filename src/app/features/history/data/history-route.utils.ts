import { HistoryRange } from './history.models';

/** Formats a Date as a month route param: "YYYY-MM". */
export function formatMonthParam(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Formats a Date as a year route param: "YYYY". */
export function formatYearParam(date: Date): string {
  return String(date.getFullYear());
}

/** Monday (start) of the week containing `date`, as a local Date. */
export function startOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - dayOfWeek);
  return d;
}

/** Formats a Date as a week route param: "YYYY-MM-DD" of that week's Monday. */
export function formatWeekParam(date: Date): string {
  const start = startOfWeekMonday(date);
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const day = String(start.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parses "YYYY-MM" into a Date (1st of that month). Returns null if invalid. */
export function parseMonthParam(param: string | null | undefined): Date | null {
  if (!param) return null;
  const m = /^(\d{4})-(\d{2})$/.exec(param);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  if (month < 0 || month > 11) return null;
  const date = new Date(year, month, 1);
  return date.getFullYear() === year && date.getMonth() === month ? date : null;
}

/** Parses "YYYY" into a Date (Jan 1 of that year). Returns null if invalid. */
export function parseYearParam(param: string | null | undefined): Date | null {
  if (!param) return null;
  const m = /^(\d{4})$/.exec(param);
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 1000 || year > 9999) return null;
  return new Date(year, 0, 1);
}

/** Parses "YYYY-MM-DD" into a Date. Returns null if invalid. */
export function parseWeekParam(param: string | null | undefined): Date | null {
  if (!param) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(param);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  // Normalize to the Monday of that week to keep URLs canonical.
  return startOfWeekMonday(date);
}

/** Parses a period param for the given range. Falls back to current period. */
export function parsePeriodParam(range: HistoryRange, param: string | null | undefined): Date {
  const parsed =
    range === 'month'
      ? parseMonthParam(param)
      : range === 'year'
        ? parseYearParam(param)
        : parseWeekParam(param);
  return parsed ?? currentPeriodDate(range);
}

/** Formats a Date as the route param for the given range. */
export function formatPeriodParam(range: HistoryRange, date: Date): string {
  switch (range) {
    case 'month':
      return formatMonthParam(date);
    case 'year':
      return formatYearParam(date);
    case 'week':
      return formatWeekParam(date);
  }
}

/** Normalizes any date to the start of the range period containing it. */
export function normalizePeriodDate(range: HistoryRange, date: Date): Date {
  switch (range) {
    case 'month':
      return new Date(date.getFullYear(), date.getMonth(), 1);
    case 'year':
      return new Date(date.getFullYear(), 0, 1);
    case 'week':
      return startOfWeekMonday(date);
  }
}

/** Current date normalized to the start of the given range period. */
export function currentPeriodDate(range: HistoryRange): Date {
  return normalizePeriodDate(range, new Date());
}

/** Human-readable period label, e.g. "December 2026" / "2026" / "Dec 14 – 20, 2026". */
export function formatPeriodLabel(range: HistoryRange, date: Date): string {
  switch (range) {
    case 'week': {
      const start = startOfWeekMonday(date);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      const startText = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const endText = end.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
      return `${startText} – ${endText}`;
    }
    case 'year':
      return date.getFullYear().toString();
    default:
      return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
}

/** Builds the route segments for a history period. */
export function historyPeriodLink(range: HistoryRange, date: Date): string[] {
  return ['/history', range, formatPeriodParam(range, date)];
}
