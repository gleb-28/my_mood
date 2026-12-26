import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { HistoryRange } from '../../data/history.models';
import { CheckInMapList } from '@features/check-ins/check-in-map-list/check-in-map-list';

/**
 * Dumb check-ins block for the History page: one map per active check-in.
 */
@Component({
  selector: 'app-history-check-ins',
  standalone: true,
  imports: [CheckInMapList],
  template: `
    @if (checkIns().length > 0) {
      <div class="custom-graphs-section">
        @for (checkIn of checkIns(); track checkIn.id) {
          <app-check-in-map-list
            [checkIn]="checkIn"
            [entries]="entries()"
            [currentMonth]="currentMonth()"
            [range]="range()"
          />
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    .custom-graphs-section {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      margin-top: 1.5rem;
    }
  `,
})
export class HistoryCheckInsComponent {
  readonly checkIns = input<CheckIn[]>([]);
  readonly entries = input.required<MoodEntry[]>();
  readonly currentMonth = input.required<Date>();
  readonly range = input<HistoryRange>('month');
}
