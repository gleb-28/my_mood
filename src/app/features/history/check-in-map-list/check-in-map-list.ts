import { Component, input, computed } from '@angular/core';
import { CheckInDefinition, MoodEntry } from '../../../core/data/mood.model';

@Component({
  selector: 'app-check-in-map-list',
  imports: [],
  templateUrl: './check-in-map-list.html',
  styleUrl: './check-in-map-list.scss',
})
export class CheckInMapList {
  checkIn = input.required<CheckInDefinition>();
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();

  protected todayDate = computed(() => {
    const today = new Date();
    const month = this.currentMonth();
    // Only return today's date if it's actually in the current viewed month
    if (today.getMonth() === month.getMonth() && today.getFullYear() === month.getFullYear()) {
      return today.getDate();
    }
    return -1;
  });

  protected completedDays = computed<number[]>(() => {
    const month = this.currentMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const completed: number[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const currentDate = new Date(year, monthIndex, day);
      const startOfDay = currentDate.getTime();
      const endOfDay = startOfDay + 86400000;

      const isCompleted = this.entries().some(
        (e) =>
          e.timestamp >= startOfDay &&
          e.timestamp < endOfDay &&
          e.checkIns?.some((c) => c.definitionId === this.checkIn().id),
      );

      if (isCompleted) {
        completed.push(day);
      }
    }
    return completed;
  });
}
