import { Component, input, computed } from '@angular/core';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { checkInCompletedDays } from '@features/history/data/history.stats';

@Component({
  selector: 'app-check-in-map-list',
  imports: [],
  templateUrl: './check-in-map-list.html',
  styleUrl: './check-in-map-list.scss',
})
export class CheckInMapList {
  checkIn = input.required<CheckIn>();
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();

  protected todayDate = computed(() => {
    const today = new Date();
    const month = this.currentMonth();
    if (today.getMonth() === month.getMonth() && today.getFullYear() === month.getFullYear()) {
      return today.getDate();
    }
    return -1;
  });

  protected completedDays = computed<number[]>(() =>
    checkInCompletedDays(this.entries(), this.currentMonth(), this.checkIn().id),
  );
}
