import { Component, input, computed, ChangeDetectionStrategy } from '@angular/core';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { HistoryRange } from '@features/history/data/history.models';
import { checkInCompletedDays, monthlyCheckInCounts } from '@features/history/data/history.stats';
import { MonthlyActivityBarGraphComponent } from '@features/history/components/monthly-activity-bar-graph/monthly-activity-bar-graph.component';
import { HistoryRangePipe } from '@features/history/pipes/history-range.pipe';

@Component({
  selector: 'app-check-in-map-list',
  imports: [HistoryRangePipe, MonthlyActivityBarGraphComponent],
  templateUrl: './check-in-map-list.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './check-in-map-list.scss',
})
export class CheckInMapList {
  checkIn = input.required<CheckIn>();
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();
  range = input<HistoryRange>('month');

  protected completedDays = computed(() =>
    this.range() === 'year'
      ? []
      : checkInCompletedDays(this.entries(), this.currentMonth(), this.checkIn().id, this.range()),
  );

  protected monthlyCounts = computed(() =>
    this.range() === 'year'
      ? monthlyCheckInCounts(this.entries(), this.currentMonth(), this.checkIn().id)
      : [],
  );

  protected totalDays = computed(() =>
    this.range() === 'year'
      ? this.monthlyCounts().reduce((sum, count) => sum + count, 0)
      : this.completedDays().length,
  );
}
