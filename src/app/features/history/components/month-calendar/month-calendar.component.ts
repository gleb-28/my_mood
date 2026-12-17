import { Component, input, output } from '@angular/core';
import { MOOD_SCALE } from '@features/moods/data/mood.models';
import { CalendarDay } from '../../data/history.models';

/**
 * Dumb month calendar grid: weekday header + day cells with a mood dot.
 * Emits `(dayClick)` for every non-empty cell; the parent decides how to react.
 */
@Component({
  selector: 'app-month-calendar',
  standalone: true,
  templateUrl: './month-calendar.component.html',
  styleUrl: './month-calendar.component.scss',
})
export class MonthCalendarComponent {
  readonly weekdays = input.required<string[]>();
  readonly days = input.required<CalendarDay[]>();
  readonly isFutureDate = input<(date: Date | null) => boolean>(() => false);

  readonly dayClick = output<CalendarDay>();

  protected readonly MOOD_SCALE = MOOD_SCALE;

  protected onDayClick(day: CalendarDay): void {
    if (!day.date) return;
    this.dayClick.emit(day);
  }
}
