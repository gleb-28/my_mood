import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, UrlTree } from '@angular/router';
import { filter, map } from 'rxjs';
import { MoodState } from '@features/moods/data/mood.state';
import { AppSettingsState } from '@features/settings/data/app-settings.state';
import { LocalStorageService } from '@core/services/local-storage.service';
import { DialogService } from '@shared/services/dialog.service';
import {
  CalendarDay,
  EXPANDED_GRAPHS_STORAGE_KEY,
  HISTORY_RANGES,
  HistoryRange,
} from './history.models';
import { MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import {
  buildPeriodCalendarDays,
  countPercentage,
  filterEntriesByPeriod,
  moodCounts,
  weekdayLabelsForRange,
} from './history.stats';
import { formatFullDate, isFutureDate, isOnDay, startOfDay } from '@shared/helpers/date.helpers';
import {
  currentPeriodDate,
  formatPeriodParam,
  historyPeriodLink,
  parsePeriodParam,
  startOfWeekMonday,
} from './history-route.utils';

/** How many log entries are rendered per page (first page + each "load more"). */
export const LOG_PAGE_SIZE = 10;

interface HistoryRouteState {
  range: HistoryRange;
  period: Date;
}

function parseHistoryRoute(url: string): HistoryRouteState {
  const segments = url.split('?')[0].split('/').filter(Boolean);
  // expected: ['history', '<range>', '<period>?']
  const rangeSegment = segments[1];
  const range: HistoryRange =
    rangeSegment === 'week' || rangeSegment === 'year' ? rangeSegment : 'month';
  const periodParam = segments[2];
  const period = parsePeriodParam(range, periodParam);
  return { range, period };
}

/** Label like "Dec 14 – 20, 2026" for the week containing `date` (Mon–Sun). */
function formatWeekRange(date: Date): string {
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

/**
 * Owns the presentation logic for the History page: which subpage (week / month / year)
 * is shown, the active period (from the route), derived calendar/counts, and
 * expanded-panel persistence.
 */
@Injectable({ providedIn: 'root' })
export class HistoryState {
  private moodState = inject(MoodState);
  private settingsState = inject(AppSettingsState);
  private localStorage = inject(LocalStorageService);
  private dialogService = inject(DialogService);
  private router = inject(Router);

  readonly selectedDay = signal<CalendarDay | null>(null);

  readonly ranges = HISTORY_RANGES;

  /** Route-derived state (range + period) from the current /history URL. */
  private readonly routeState = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => parseHistoryRoute(this.router.url)),
    ),
    { initialValue: parseHistoryRoute(this.router.url) },
  );

  /** Reset pagination whenever the viewed period (range + anchor) changes. */
  private readonly _resetOnPeriodChange = effect(() => {
    // depend on range+period key
    this.range();
    this.currentMonth().getTime();
    // skip reset side effect on very first computation? we want initial state = first page anyway.
    // Use untracked write pattern by scheduling microtask to avoid signal-write-during-effect warnings in some cases.
    if (this._periodInitialized) {
      this.resetLogPagination();
    } else {
      this._periodInitialized = true;
    }
  });
  private _periodInitialized = false;

  /**
   * Which History subpage is shown: week / month / year.
   * Derived from the child route URL (`/history/week/:period`, ...).
   */
  readonly range = computed<HistoryRange>(() => this.routeState().range);

  /**
   * The active period anchor date, derived from the route param.
   * - month: 1st of the month
   * - year: Jan 1 of the year
   * - week: Monday of the week
   */
  readonly currentMonth = computed<Date>(() => this.routeState().period);

  /** True when the viewed period is today's week/month/year for the active range. */
  readonly isCurrentPeriod = computed<boolean>(
    () => this.currentMonth().getTime() === currentPeriodDate(this.range()).getTime(),
  );

  /** Title for the period navigation bar, e.g. "December 2026" / "2026" / "Dec 14 – 20, 2026". */
  readonly rangeLabel = computed<string>(() => {
    const date = this.currentMonth();
    switch (this.range()) {
      case 'week':
        return formatWeekRange(date);
      case 'year':
        return date.getFullYear().toString();
      default:
        return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
  });

  readonly weekdays = computed(() =>
    weekdayLabelsForRange(this.range(), this.settingsState.weekStartDay()),
  );

  readonly filteredEntries = computed<MoodEntry[]>(() =>
    filterEntriesByPeriod(this.moodState.entries(), this.currentMonth(), this.range()),
  );

  readonly calendarDays = computed<CalendarDay[]>(() =>
    buildPeriodCalendarDays(
      this.currentMonth(),
      this.moodState.entries(),
      this.settingsState.weekStartDay(),
      this.range(),
    ),
  );

  readonly moodCounts = computed(() => moodCounts(this.filteredEntries()));

  /** Number of log entries currently revealed; reset to one page when the period changes. */
  readonly visibleLogCount = signal(LOG_PAGE_SIZE);

  /** Entries rendered in the log list — `filteredEntries` sliced to the visible count. */
  readonly visibleEntries = computed<MoodEntry[]>(() =>
    this.filteredEntries().slice(0, this.visibleLogCount()),
  );

  readonly hasMoreEntries = computed(() => this.visibleLogCount() < this.filteredEntries().length);

  readonly expandedGraphs = signal<Record<string, boolean>>(
    this.localStorage.getJSON<Record<string, boolean>>(EXPANDED_GRAPHS_STORAGE_KEY, {}),
  );

  /** Navigates to the History subpage (week / month / year) for its current period. */
  setRange(range: HistoryRange): void {
    if (this.range() === range) return;
    this.navigateToPeriod(range, currentPeriodDate(range));
  }

  /** UrlTree for the current period of a History subpage. */
  rangeUrl(range: HistoryRange): UrlTree {
    return this.router.createUrlTree(historyPeriodLink(range, currentPeriodDate(range)));
  }

  /** Moves to the previous period of the active range. */
  prevPeriod(): void {
    this.navigateToPeriod(this.range(), shiftDate(this.currentMonth(), this.range(), -1));
  }

  /** Moves to the next period of the active range. */
  nextPeriod(): void {
    this.navigateToPeriod(this.range(), shiftDate(this.currentMonth(), this.range(), 1));
  }

  prevMonth(): void {
    this.prevPeriod();
  }

  nextMonth(): void {
    this.nextPeriod();
  }

  /** True while the next page is being appended (shows the spinner before new cards render). */
  readonly isLoadingMoreEntries = signal(false);

  /**
   * Reveals the next page of log entries. Resolves on the tick the page is appended,
   * so the spinner is painted while the (re)load takes a moment.
   */
  loadMoreEntries(): Promise<void> {
    if (!this.hasMoreEntries() || this.isLoadingMoreEntries()) return Promise.resolve();
    this.isLoadingMoreEntries.set(true);
    return new Promise((resolve) => {
      setTimeout(() => {
        this.visibleLogCount.update((count) => count + LOG_PAGE_SIZE);
        this.isLoadingMoreEntries.set(false);
        resolve();
      }, 150);
    });
  }

  countPercentage(score: MoodScore): string {
    return countPercentage(this.moodCounts(), score);
  }

  isFutureDate(date: Date | null): boolean {
    return isFutureDate(date);
  }

  onDayClick(day: CalendarDay): void {
    if (!day.date || isFutureDate(day.date)) return;
    this.selectedDay.set(day);
  }

  closeDayModal(): void {
    this.selectedDay.set(null);
  }

  getEntryForDate(date: Date): MoodEntry | undefined {
    const dayStart = startOfDay(date);
    return this.moodState.entries().find((entry) => isOnDay(entry.timestamp, dayStart));
  }

  /** Confirms and deletes a mood entry. */
  async deleteEntry(entry: MoodEntry): Promise<void> {
    const confirmed = await this.dialogService.confirm({
      title: 'delete mood entry?',
      message: `are you sure you want to delete the mood entry for ${formatFullDate(entry.timestamp)}?`,
      confirmText: 'delete',
      isDanger: true,
    });
    if (confirmed) await this.moodState.deleteMood(entry.id);
  }

  isGraphExpanded(scaleMetricId: string): boolean {
    return this.expandedGraphs()[scaleMetricId] === true;
  }

  toggleGraph(scaleMetricId: string): void {
    this.expandedGraphs.update((current) => {
      const next = { ...current, [scaleMetricId]: !current[scaleMetricId] };
      this.localStorage.setJSON(EXPANDED_GRAPHS_STORAGE_KEY, next);
      return next;
    });
  }

  private navigateToPeriod(range: HistoryRange, date: Date): void {
    this.router.navigate(historyPeriodLink(range, date));
    this.resetLogPagination();
  }

  private resetLogPagination(): void {
    this.visibleLogCount.set(LOG_PAGE_SIZE);
    this.isLoadingMoreEntries.set(false);
  }
}

/** Moves `date` by `delta` periods of the given range (week / month / year). */
function shiftDate(date: Date, range: HistoryRange, delta: number): Date {
  const base = range === 'week' ? startOfWeekMonday(date) : date;
  const next = new Date(base);
  if (range === 'year') next.setFullYear(next.getFullYear() + delta);
  else if (range === 'week') next.setDate(next.getDate() + 7 * delta);
  else next.setMonth(next.getMonth() + delta);
  return next;
}
