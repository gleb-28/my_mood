import { Injectable, computed, inject, signal } from '@angular/core';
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
  buildCalendarDays,
  countPercentage,
  filterEntriesByMonth,
  moodCounts,
  weekdayLabels,
} from './history.stats';
import { formatFullDate, isFutureDate, isOnDay, startOfDay } from '@shared/helpers/date.helpers';

/** How many log entries are rendered per page (first page + each "load more"). */
export const LOG_PAGE_SIZE = 10;

function rangeFromUrl(url: string): HistoryRange {
  const segment = url.split('?')[0].split('/')[2];
  return segment === 'week' || segment === 'year' ? segment : 'month';
}

/** Moves `date` by `delta` periods of the given range (week / month / year). */
function shiftDate(date: Date, range: HistoryRange, delta: number): Date {
  const next = new Date(date);
  if (range === 'year') next.setFullYear(next.getFullYear() + delta);
  else if (range === 'week') next.setDate(next.getDate() + 7 * delta);
  else next.setMonth(next.getMonth() + delta);
  return next;
}

/** Label like "Dec 14 – 20, 2026" for the week containing `date` (Mon–Sun). */
function formatWeekRange(date: Date): string {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = (start.getDay() + 6) % 7; // Monday = 0
  start.setDate(start.getDate() - dayOfWeek);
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
 * is shown, the derived calendar/counts, and expanded-panel persistence.
 */
@Injectable({ providedIn: 'root' })
export class HistoryState {
  private moodState = inject(MoodState);
  private settingsState = inject(AppSettingsState);
  private localStorage = inject(LocalStorageService);
  private dialogService = inject(DialogService);
  private router = inject(Router);

  readonly currentMonth = signal(new Date());
  readonly selectedDay = signal<CalendarDay | null>(null);

  readonly ranges = HISTORY_RANGES;

  /**
   * Which History subpage is shown: week / month / year.
   * Derived from the child route URL (`/history/week`, `/history/month`, `/history/year`).
   */
  readonly range = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => rangeFromUrl(this.router.url)),
    ),
    { initialValue: rangeFromUrl(this.router.url) },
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

  readonly weekdays = computed(() => weekdayLabels(this.settingsState.weekStartDay()));

  readonly filteredEntries = computed<MoodEntry[]>(() =>
    filterEntriesByMonth(this.moodState.entries(), this.currentMonth()),
  );

  readonly calendarDays = computed<CalendarDay[]>(() =>
    buildCalendarDays(
      this.currentMonth(),
      this.moodState.entries(),
      this.settingsState.weekStartDay(),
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

  /** Navigates to the History subpage (week / month / year). */
  setRange(range: HistoryRange): void {
    if (this.range() === range) return;
    this.router.navigate(['/history', range]);
    this.resetLogPagination();
  }

  /** UrlTree for a History subpage (for router-link style navigation). */
  rangeUrl(range: HistoryRange): UrlTree {
    return this.router.createUrlTree(['/history', range]);
  }

  /** Moves to the previous period of the active range. */
  prevPeriod(): void {
    this.currentMonth.update((date) => shiftDate(date, this.range(), -1));
    this.resetLogPagination();
  }

  /** Moves to the next period of the active range. */
  nextPeriod(): void {
    this.currentMonth.update((date) => shiftDate(date, this.range(), 1));
    this.resetLogPagination();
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

  private resetLogPagination(): void {
    this.visibleLogCount.set(LOG_PAGE_SIZE);
    this.isLoadingMoreEntries.set(false);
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
}
