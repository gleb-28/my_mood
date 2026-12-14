const MS_PER_DAY = 86_400_000;

/** Local start-of-day timestamp (ms) for the given date. */
export function startOfDay(date: Date = new Date()): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Local end-of-day (exclusive) timestamp (ms) for the given date. */
export function endOfDay(date: Date): number {
  return startOfDay(date) + MS_PER_DAY;
}

/** Local start-of-month timestamp (ms) for the given date. */
export function startOfMonth(date: Date = new Date()): number {
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

/** Local end-of-month (exclusive) timestamp (ms) for the given date. */
export function endOfMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime();
}

/** Whether a given entry timestamp falls on the same local day as `date`. */
export function isSameDay(timestamp: number, date: Date): boolean {
  const start = startOfDay(date);
  return timestamp >= start && timestamp < start + MS_PER_DAY;
}

/** Whether an entry timestamp falls within the local day starting at `dayStart`. */
export function isOnDay(timestamp: number, dayStart: number): boolean {
  return timestamp >= dayStart && timestamp < dayStart + MS_PER_DAY;
}

/** Whether two dates are the same local calendar day. */
export function isSameDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Number of days in the month containing `date`. */
export function daysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}
