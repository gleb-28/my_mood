import { Component, computed, inject, signal } from '@angular/core';
import { LocalStorageService } from '@core/services/local-storage.service';
import {
  SegmentedToggleComponent,
  SegmentedToggleOption,
} from '@shared/ui/segmented-toggle/segmented-toggle.component';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { AppSettingsState } from '@features/settings/data/app-settings.state';
import { HistoryState } from '@features/history/data/history.state';
import { buildYearHeatmap } from '@features/history/data/history.stats';
import {
  CalendarDay,
  HEATMAP_LAYOUT_STORAGE_KEY,
  HeatmapLayout,
} from '@features/history/data/history.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { MoodHeatmapComponent } from '@features/history/components/mood-heatmap/mood-heatmap.component';
import { MoodCountsComponent } from '@features/history/components/mood-counts/mood-counts.component';
import { HistoryGraphsComponent } from '@features/history/components/history-graphs/history-graphs.component';
import { HistoryCheckInsComponent } from '@features/history/components/history-check-ins/history-check-ins.component';
import { HistoryTagsComponent } from '@features/history/components/history-tags/history-tags.component';
import { HistoryLogComponent } from '@features/history/components/history-log/history-log.component';

/**
 * Year subpage of History: mood heatmap instead of the month calendar, yearly mood
 * and scale graphs with month-labeled x-axes plus a monthly average-daily-mood bar
 * graph, monthly activity bar graphs for check-ins/tags, and the year log.
 */
@Component({
  selector: 'app-history-year-view',
  standalone: true,
  imports: [
    MoodHeatmapComponent,
    MoodCountsComponent,
    HistoryGraphsComponent,
    HistoryCheckInsComponent,
    HistoryTagsComponent,
    HistoryLogComponent,
    SegmentedToggleComponent,
  ],
  templateUrl: './year-view.component.html',
  styleUrl: './year-view.component.scss',
})
export class YearViewComponent {
  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);
  private settingsState = inject(AppSettingsState);
  private history = inject(HistoryState);
  private localStorage = inject(LocalStorageService);

  protected range = this.history.range;
  protected currentMonth = this.history.currentMonth;
  protected filteredEntries = this.history.filteredEntries;
  protected visibleEntries = this.history.visibleEntries;
  protected hasMoreEntries = this.history.hasMoreEntries;
  protected expandedGraphs = this.history.expandedGraphs;
  protected allEntries = this.moodState.entries;
  protected scaleMetrics = this.scaleMetricsState.metrics;
  protected checkIns = this.checkInsState.checkIns;
  protected tagGroups = this.tagsState.groups;
  protected tags = this.tagsState.tags;

  protected readonly heatmapLayoutOptions: readonly SegmentedToggleOption<HeatmapLayout>[] = [
    { id: 'weeks', label: 'weeks', icon: 'vertical_distribute' },
    { id: 'months', label: 'months', icon: 'horizontal_distribute' }, 
  ];

  protected heatmapLayout = signal<HeatmapLayout>(this.readHeatmapLayout());

  protected setHeatmapLayout(layout: HeatmapLayout): void {
    this.heatmapLayout.set(layout);
    this.localStorage.setString(HEATMAP_LAYOUT_STORAGE_KEY, layout);
  }

  protected heatmap = computed(() =>
    buildYearHeatmap(
      this.filteredEntries(),
      this.currentMonth(),
      this.settingsState.weekStartDay(),
    ),
  );

  protected isFutureDate = (date: Date | null) => this.history.isFutureDate(date);
  protected onDayClick = (day: CalendarDay) => this.history.onDayClick(day);
  protected toggleGraph = (metricId: string) => this.history.toggleGraph(metricId);
  protected loadMoreEntries = () => this.history.loadMoreEntries();

  async deleteEntry(entry: MoodEntry): Promise<void> {
    await this.history.deleteEntry(entry);
  }

  private readHeatmapLayout(): HeatmapLayout {
    return this.localStorage.getString(HEATMAP_LAYOUT_STORAGE_KEY) === 'months'
      ? 'months'
      : 'weeks';
  }
}
