import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { MOOD_SCALE } from '@features/moods/data/mood.models';
import { CalendarDay } from '../../data/history.models';

/**
 * Dumb mood calendar grid: weekday header + day cells with a mood dot.
 * Renders whatever `days` the parent passes (a full month grid or a single week).
 * Emits `(dayClick)` for every non-empty cell; the parent decides how to react.
 */
@Component({
  selector: 'app-mood-calendar',
  standalone: true,
  templateUrl: './mood-calendar.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './mood-calendar.component.scss',
})
export class MoodCalendarComponent {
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
