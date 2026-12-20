import { Component, computed, inject } from '@angular/core';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { HistoryState } from '@features/history/data/history.state';
import { CalendarDay, HistoryRange } from '@features/history/data/history.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { MoodCalendarComponent } from '@features/history/components/mood-calendar/mood-calendar.component';
import { MoodCountsComponent } from '@features/history/components/mood-counts/mood-counts.component';
import { HistoryGraphsComponent } from '@features/history/components/history-graphs/history-graphs.component';
import { HistoryCheckInsComponent } from '@features/history/components/history-check-ins/history-check-ins.component';
import { HistoryTagsComponent } from '@features/history/components/history-tags/history-tags.component';
import { HistoryLogComponent } from '@features/history/components/history-log/history-log.component';

/** Range-specific copy/icon for the shared period subpage. */
const RANGE_META: Record<HistoryRange, { icon: string; emptyLog: string }> = {
  week: { icon: 'date_range', emptyLog: 'No moods logged this week.' },
  month: { icon: 'calendar_month', emptyLog: 'No moods logged this month.' },
  year: { icon: 'calendar_view_month', emptyLog: 'No moods logged this year.' },
};

/**
 * Shared subpage for History ranges (week / month, and year next). The active range
 * comes from the route via HistoryState, so the same blocks render for every period;
 * the calendar/graphs adapt to the range through their `range` inputs.
 */
@Component({
  selector: 'app-history-period-view',
  standalone: true,
  imports: [
    MoodCalendarComponent,
    MoodCountsComponent,
    HistoryGraphsComponent,
    HistoryCheckInsComponent,
    HistoryTagsComponent,
    HistoryLogComponent,
  ],
  templateUrl: './period-view.component.html',
})
export class HistoryPeriodViewComponent {
  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);
  private history = inject(HistoryState);

  protected range = this.history.range;
  protected meta = computed(() => RANGE_META[this.range()]);
  protected currentMonth = this.history.currentMonth;
  protected weekdays = this.history.weekdays;
  protected calendarDays = this.history.calendarDays;
  protected filteredEntries = this.history.filteredEntries;
  protected visibleEntries = this.history.visibleEntries;
  protected hasMoreEntries = this.history.hasMoreEntries;
  protected expandedGraphs = this.history.expandedGraphs;
  protected allEntries = this.moodState.entries;
  protected scaleMetrics = this.scaleMetricsState.metrics;
  protected checkIns = this.checkInsState.checkIns;
  protected tagGroups = this.tagsState.groups;
  protected tags = this.tagsState.tags;

  protected isFutureDate = (date: Date | null) => this.history.isFutureDate(date);
  protected onDayClick = (day: CalendarDay) => this.history.onDayClick(day);
  protected toggleGraph = (metricId: string) => this.history.toggleGraph(metricId);
  protected loadMoreEntries = () => this.history.loadMoreEntries();

  async deleteEntry(entry: MoodEntry): Promise<void> {
    await this.history.deleteEntry(entry);
  }
}
