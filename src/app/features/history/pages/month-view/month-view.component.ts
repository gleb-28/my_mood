import { Component, inject } from '@angular/core';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { HistoryState } from '@features/history/data/history.state';
import { CalendarDay } from '@features/history/data/history.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { MonthCalendarComponent } from '@features/history/components/month-calendar/month-calendar.component';
import { MoodCountsComponent } from '@features/history/components/mood-counts/mood-counts.component';
import { HistoryGraphsComponent } from '@features/history/components/history-graphs/history-graphs.component';
import { HistoryCheckInsComponent } from '@features/history/components/history-check-ins/history-check-ins.component';
import { HistoryTagsComponent } from '@features/history/components/history-tags/history-tags.component';
import { HistoryLogComponent } from '@features/history/components/history-log/history-log.component';

/**
 * Month subpage of History: calendar, mood counts, graphs, check-ins, tag stats and log.
 * Composes the dumb history blocks and binds them to HistoryState.
 */
@Component({
  selector: 'app-history-month-view',
  standalone: true,
  imports: [
    MonthCalendarComponent,
    MoodCountsComponent,
    HistoryGraphsComponent,
    HistoryCheckInsComponent,
    HistoryTagsComponent,
    HistoryLogComponent,
  ],
  templateUrl: './month-view.component.html',
})
export class HistoryMonthViewComponent {
  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);
  private history = inject(HistoryState);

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
