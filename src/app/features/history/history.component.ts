import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MoodState } from '../../core/data/mood.state';
import {
  CalendarDay,
  EXPANDED_GRAPHS_STORAGE_KEY,
  MOOD_SCALE,
  MoodEntry,
  MoodScore,
} from '../../core/data/models';
import { DayEntryModalComponent } from './day-entry-modal/day-entry-modal.component';
import { MoodGraphComponent } from './mood-graph/mood-graph.component';
import { LoggedAtPipe } from '../../shared/pipes/logged-at.pipe';
import { MetricConfigState } from '../../core/data/metric-config.state';
import { MetricGraphComponent } from './metric-graph/metric-graph.component';
import { CheckInState } from '../../core/data/check-in.state';
import { CheckInMapList } from './check-in-map-list/check-in-map-list';
import { AppSettingsState } from '../../core/data/app-settings.state';
import { TagsState } from '../../core/data/tags.state';
import { TagGroupStatsComponent } from './tag-group-stats/tag-group-stats.component';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [
    DatePipe,
    DayEntryModalComponent,
    MoodGraphComponent,
    LoggedAtPipe,
    MetricGraphComponent,
    CheckInMapList,
    TagGroupStatsComponent,
  ],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
})
export class HistoryComponent {
  protected moodState = inject(MoodState);
  protected metricConfigState = inject(MetricConfigState);
  protected checkInState = inject(CheckInState);
  protected settingsState = inject(AppSettingsState);
  protected tagsState = inject(TagsState);

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;
  protected weekdays = computed(() => {
    const start = this.settingsState.weekStartDay();
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    // Rotates the array based on preference (e.g., Monday start -> ['Mon', 'Tue'... 'Sun'])
    return [...days.slice(start), ...days.slice(0, start)];
  });

  // Current month being viewed
  protected currentMonth = signal(new Date());

  protected selectedDay = signal<CalendarDay | null>(null);
  protected activeMetricDefinitions = this.metricConfigState.definitions;
  protected activeCheckIns = this.checkInState.definitions;

  protected expandedGraphs = signal<Record<string, boolean>>(this.loadExpandedState());

  // Entries filtered by current month and sorted by loggedAt
  protected filteredEntries = computed(() => {
    const month = this.currentMonth();
    const startOfMonth = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
    const endOfMonth = new Date(
      month.getFullYear(),
      month.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    ).getTime();

    return (
      this.moodState
        .entries()
        .filter((entry) => entry.timestamp >= startOfMonth && entry.timestamp <= endOfMonth)
        // Sort here: Newest loggedAt first, falling back to timestamp
        .sort((a, b) => {
          const timestampA = a.loggedAt ?? a.timestamp;
          const timestampB = b.loggedAt ?? b.timestamp;
          return b.timestamp - a.timestamp;
        })
    );
  });

  // Calendar grid for current month
  protected calendarDays = computed<CalendarDay[]>(() => {
    const month = this.currentMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const today = new Date();

    const firstDay = new Date(year, monthIndex, 1);
    const lastDay = new Date(year, monthIndex + 1, 0);
    const daysInMonth = lastDay.getDate();
    const weekStart = this.settingsState.weekStartDay();
    const firstDayOfWeek = firstDay.getDay();
    const offset = (firstDayOfWeek - weekStart + 7) % 7;

    const days: CalendarDay[] = [];

    // Add empty cells for days before the first day of the month
    for (let i = 0; i < offset; i++) {
      days.push({ date: null, day: 0, isToday: false });
    }

    // Add actual days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, monthIndex, day);
      const isToday = date.toDateString() === today.toDateString();

      // Find the latest mood entry for this day
      const startOfDay = new Date(year, monthIndex, day, 0, 0, 0, 0).getTime();
      const endOfDay = new Date(year, monthIndex, day, 23, 59, 59, 999).getTime();

      const dayEntries = this.moodState
        .entries()
        .filter((entry) => entry.timestamp >= startOfDay && entry.timestamp <= endOfDay);

      const latestEntry = dayEntries.length > 0 ? dayEntries[dayEntries.length - 1] : null;

      days.push({
        date,
        day,
        isToday,
        moodScore: latestEntry?.score,
      });
    }

    return days;
  });

  isFutureDate(date: Date | null): boolean {
    if (!date) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date > today;
  }

  onDayClick(calendarDay: CalendarDay) {
    if (!calendarDay.date || this.isFutureDate(calendarDay.date)) return;
    this.selectedDay.set(calendarDay);
  }

  getEntryForDate(date: Date): MoodEntry | undefined {
    const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const endOfDay = startOfDay + 86400000;

    return this.moodState
      .entries()
      .find((entry) => entry.timestamp >= startOfDay && entry.timestamp < endOfDay);
  }

  closeDayModal() {
    this.selectedDay.set(null);
  }

  // Mood counts for current month
  protected moodCounts = computed(() => {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    this.filteredEntries().forEach((entry) => {
      counts[entry.score]++;
    });
    return counts;
  });

  prevMonth() {
    this.currentMonth.update((date) => {
      const newDate = new Date(date);
      newDate.setMonth(newDate.getMonth() - 1);
      return newDate;
    });
  }

  nextMonth() {
    this.currentMonth.update((date) => {
      const newDate = new Date(date);
      newDate.setMonth(newDate.getMonth() + 1);
      return newDate;
    });
  }

  getCountPercentage(score: MoodScore): string {
    const counts = this.moodCounts();
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    if (total === 0) return '0';

    // Round to nearest whole number and return as string
    return Math.round((counts[score] / total) * 100).toString();
  }

  getMoodColor(score: MoodScore): string {
    return `${MOOD_SCALE[score].color}20`;
  }

  protected isGraphExpanded(metricId: string): boolean {
    return this.expandedGraphs()[metricId] === true;
  }

  protected toggleGraph(metricId: string) {
    this.expandedGraphs.update((current) => {
      const newState = {
        ...current,
        [metricId]: !current[metricId],
      };

      // Save to localStorage
      localStorage.setItem(EXPANDED_GRAPHS_STORAGE_KEY, JSON.stringify(newState));

      return newState;
    });
  }

  // Helper to get labels for the graph (e.g., "Dec 1", "Dec 2")
  protected graphLabels = computed(() => {
    return this.filteredEntries().map((entry) => {
      const date = new Date(entry.timestamp);
      return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    });
  });

  private loadExpandedState(): Record<string, boolean> {
    try {
      const stored = localStorage.getItem(EXPANDED_GRAPHS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }

  formatDate(timestamp: number): string {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
  }

  formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  deleteEntry(id: string) {
    if (confirm('delete this mood entry?')) {
      this.moodState.deleteMood(id);
    }
  }
}
