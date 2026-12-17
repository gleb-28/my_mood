import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodState } from '@features/moods/data/mood.state';
import { AppSettingsState } from '@features/settings/data/app-settings.state';
import { LocalStorageService } from '@core/services/local-storage.service';
import { CalendarDay, EXPANDED_GRAPHS_STORAGE_KEY } from './history.models';
import { MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import {
  buildCalendarDays,
  countPercentage,
  filterEntriesByMonth,
  moodCounts,
  weekdayLabels,
} from './history.stats';
import { isFutureDate, isOnDay, startOfDay } from '@shared/helpers/date.helpers';

/** How many log entries are rendered per page (first page + each "load more"). */
export const LOG_PAGE_SIZE = 10;

/**
 * Owns the presentation logic for the History page: which month is shown,
 * the derived calendar/counts, and expanded-panel persistence.
 */
@Injectable({ providedIn: 'root' })
export class HistoryState {
  private moodState = inject(MoodState);
  private settingsState = inject(AppSettingsState);
  private localStorage = inject(LocalStorageService);

  readonly currentMonth = signal(new Date());
  readonly selectedDay = signal<CalendarDay | null>(null);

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

  /** Number of log entries currently revealed; reset to one page when the month changes. */
  readonly visibleLogCount = signal(LOG_PAGE_SIZE);

  /** Entries rendered in the log list — `filteredEntries` sliced to the visible count. */
  readonly visibleEntries = computed<MoodEntry[]>(() =>
    this.filteredEntries().slice(0, this.visibleLogCount()),
  );

  readonly hasMoreEntries = computed(() => this.visibleLogCount() < this.filteredEntries().length);

  readonly expandedGraphs = signal<Record<string, boolean>>(
    this.localStorage.getJSON<Record<string, boolean>>(EXPANDED_GRAPHS_STORAGE_KEY, {}),
  );

  prevMonth(): void {
    this.currentMonth.update((date) => {
      const next = new Date(date);
      next.setMonth(next.getMonth() - 1);
      return next;
    });
    this.resetLogPagination();
  }

  nextMonth(): void {
    this.currentMonth.update((date) => {
      const next = new Date(date);
      next.setMonth(next.getMonth() + 1);
      return next;
    });
    this.resetLogPagination();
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
