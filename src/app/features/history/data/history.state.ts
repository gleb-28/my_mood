import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodState } from '../../moods/data/mood.state';
import { AppSettingsState } from '../../settings/data/app-settings.state';
import { LocalStorageService } from '../../../core/services/local-storage.service';
import { CalendarDay, EXPANDED_GRAPHS_STORAGE_KEY } from './history.models';
import { MoodEntry, MoodScore } from '../../moods/data/mood.models';
import {
  buildCalendarDays,
  countPercentage,
  filterEntriesByMonth,
  moodCounts,
  weekdayLabels,
} from './history.stats';
import { isFutureDate, isOnDay, startOfDay } from '../../../shared/helpers/date.helpers';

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

  readonly expandedGraphs = signal<Record<string, boolean>>(
    this.localStorage.getJSON<Record<string, boolean>>(EXPANDED_GRAPHS_STORAGE_KEY, {}),
  );

  prevMonth(): void {
    this.currentMonth.update((date) => {
      const next = new Date(date);
      next.setMonth(next.getMonth() - 1);
      return next;
    });
  }

  nextMonth(): void {
    this.currentMonth.update((date) => {
      const next = new Date(date);
      next.setMonth(next.getMonth() + 1);
      return next;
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
