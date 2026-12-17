import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HistoryState } from './data/history.state';
import {
  SegmentedToggleComponent,
  SegmentedToggleOption,
} from '@shared/ui/segmented-toggle/segmented-toggle.component';
import { HistoryRange } from './data/history.models';
import { DayEntryModalComponent } from '@features/moods/day-entry-modal/day-entry-modal.component';
import { PeriodNavComponent } from './components/period-nav/period-nav.component';

/**
 * History page shell: subpage toggle (week / month / year as router links), period
 * navigation and a `<router-outlet>` for the active lazy-loaded subpage.
 */
@Component({
  selector: 'app-history',
  standalone: true,
  imports: [RouterOutlet, DayEntryModalComponent, SegmentedToggleComponent, PeriodNavComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
})
export class HistoryComponent {
  protected history = inject(HistoryState);

  protected range = this.history.range;
  protected rangeLabel = this.history.rangeLabel;
  protected selectedDay = this.history.selectedDay;

  /** Toggle options; each is a router link to its subpage (`/history/week`, ...). */
  protected rangeOptions = computed<SegmentedToggleOption<HistoryRange>[]>(() =>
    this.history.ranges.map((r) => ({ ...r, link: ['/history', r.id] })),
  );

  protected prevPeriod = () => this.history.prevPeriod();
  protected nextPeriod = () => this.history.nextPeriod();
  protected getEntryForDate = (date: Date) => this.history.getEntryForDate(date);
  protected closeDayModal = () => this.history.closeDayModal();
}
