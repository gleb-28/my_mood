import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MoodState } from '../moods/data/mood.state';
import { ScaleMetricsState } from '../scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '../check-ins/data/check-in.state';
import { TagsState } from '../tags/data/tag.state';
import { MOOD_SCALE, MoodEntry } from '../moods/data/mood.models';
import { HistoryState } from './data/history.state';
import { formatFullDate, formatRelativeDay } from '../../shared/helpers/date.helpers';
import { DayEntryModalComponent } from '../moods/day-entry-modal/day-entry-modal.component';
import { MoodGraphComponent } from '../moods/mood-graph/mood-graph.component';
import { LoggedAtPipe } from '../../shared/pipes/logged-at.pipe';
import { ScaleMetricGraphComponent } from '../scale-metrics/scale-metric-graph/scale-metric-graph.component';
import { CheckInMapList } from '../check-ins/check-in-map-list/check-in-map-list';
import { TagGroupStatsComponent } from '../tags/tag-group-stats/tag-group-stats.component';
import { DialogService } from '../../shared/services/dialog.service';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [
    DatePipe,
    DayEntryModalComponent,
    MoodGraphComponent,
    LoggedAtPipe,
    ScaleMetricGraphComponent,
    CheckInMapList,
    TagGroupStatsComponent,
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
  protected calendarDays = this.history.calendarDays;
  protected moodCounts = this.history.moodCounts;
  protected expandedGraphs = this.history.expandedGraphs;

  isFutureDate = this.history.isFutureDate;
  onDayClick = this.history.onDayClick;
  getEntryForDate = this.history.getEntryForDate;
  closeDayModal = this.history.closeDayModal;
  prevMonth = this.history.prevMonth;
  nextMonth = this.history.nextMonth;
  isGraphExpanded = this.history.isGraphExpanded;
  toggleGraph = this.history.toggleGraph;

  getCountPercentage = this.history.countPercentage;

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
