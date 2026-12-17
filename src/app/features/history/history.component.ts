import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { MOOD_SCALE, MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import { CalendarDay } from './data/history.models';
import { HistoryState } from './data/history.state';
import { formatFullDate, formatRelativeDay } from '@shared/helpers/date.helpers';
import { DayEntryModalComponent } from '@features/moods/day-entry-modal/day-entry-modal.component';
import { MoodGraphComponent } from '@features/moods/mood-graph/mood-graph.component';
import { ScaleMetricGraphComponent } from '@features/scale-metrics/scale-metric-graph/scale-metric-graph.component';
import { CheckInMapList } from '@features/check-ins/check-in-map-list/check-in-map-list';
import { TagGroupStatsComponent } from '@features/tags/tag-group-stats/tag-group-stats.component';
import { DialogService } from '@shared/services/dialog.service';
import { AccordionComponent } from '@shared/ui/accordion/accordion.component';
import { MoodEntryCardComponent } from '@shared/ui/card/mood-entry-card.component';
import { LoadOnViewportDirective } from '@shared/directives/load-on-viewport.directive';
import { SpinnerComponent } from '@shared/ui/spinner/spinner.component';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [
    DatePipe,
    DayEntryModalComponent,
    MoodGraphComponent,
    ScaleMetricGraphComponent,
    CheckInMapList,
    TagGroupStatsComponent,
    AccordionComponent,
    MoodEntryCardComponent,
    LoadOnViewportDirective,
    SpinnerComponent,
  ],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
})
export class HistoryComponent {
  protected moodState = inject(MoodState);
  protected scaleMetricsState = inject(ScaleMetricsState);
  protected checkInsState = inject(CheckInsState);
  protected tagsState = inject(TagsState);
  protected history = inject(HistoryState);
  private dialogService = inject(DialogService);

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  protected activeScaleMetricDefinitions = this.scaleMetricsState.metrics;
  protected activeCheckIns = this.checkInsState.checkIns;

  // Aliases to HistoryState signals/computeds so the template stays declarative.
  protected weekdays = this.history.weekdays;
  protected currentMonth = this.history.currentMonth;
  protected selectedDay = this.history.selectedDay;
  protected filteredEntries = this.history.filteredEntries;
  protected visibleEntries = this.history.visibleEntries;
  protected visibleLogCount = this.history.visibleLogCount;
  protected hasMoreEntries = this.history.hasMoreEntries;
  protected calendarDays = this.history.calendarDays;
  protected moodCounts = this.history.moodCounts;
  protected expandedGraphs = this.history.expandedGraphs;

  isFutureDate = (date: Date | null) => this.history.isFutureDate(date);
  onDayClick = (day: CalendarDay) => this.history.onDayClick(day);
  getEntryForDate = (date: Date) => this.history.getEntryForDate(date);
  closeDayModal = () => this.history.closeDayModal();
  prevMonth = () => this.history.prevMonth();
  nextMonth = () => this.history.nextMonth();
  isGraphExpanded = (metricId: string) => this.history.isGraphExpanded(metricId);
  toggleGraph = (metricId: string) => this.history.toggleGraph(metricId);
  loadMoreEntries = () => this.history.loadMoreEntries();

  getCountPercentage = (score: MoodScore) => this.history.countPercentage(score);

  formatDate(timestamp: number): string {
    return formatRelativeDay(timestamp);
  }

  async deleteEntry(entry: MoodEntry) {
    const confirmed = await this.dialogService.confirm({
      title: 'delete mood entry?',
      message: `are you sure you want to delete the mood entry for ${formatFullDate(entry.timestamp)}?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      await this.moodState.deleteMood(entry.id);
    }
  }
}
