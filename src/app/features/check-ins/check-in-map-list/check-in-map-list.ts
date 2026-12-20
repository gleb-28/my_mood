import { Component, input, computed } from '@angular/core';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { HistoryRange } from '@features/history/data/history.models';
import { checkInCompletedDays } from '@features/history/data/history.stats';
import { HistoryRangePipe } from '@features/history/pipes/history-range.pipe';

@Component({
  selector: 'app-check-in-map-list',
  imports: [HistoryRangePipe],
  templateUrl: './check-in-map-list.html',
  styleUrl: './check-in-map-list.scss',
})
export class CheckInMapList {
  checkIn = input.required<CheckIn>();
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();
  range = input<HistoryRange>('month');

  protected completedDays = computed(() =>
    checkInCompletedDays(this.entries(), this.currentMonth(), this.checkIn().id, this.range()),
  );
}
