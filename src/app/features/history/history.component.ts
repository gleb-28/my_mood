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
import { historyPeriodLink } from './data/history-route.utils';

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

  /**
   * Toggle options; each links to the subpage for the current anchor date, so
   * switching ranges preserves the period being viewed (e.g. month 2026-05 -> year 2026).
   */
  protected rangeOptions = computed<SegmentedToggleOption<HistoryRange>[]>(() => {
    const anchor = this.history.currentMonth();
    return this.history.ranges.map((r) => ({ ...r, link: historyPeriodLink(r.id, anchor) }));
  });

  protected prevPeriod = () => this.history.prevPeriod();
  protected nextPeriod = () => this.history.nextPeriod();
  protected getEntryForDate = (date: Date) => this.history.getEntryForDate(date);
  protected closeDayModal = () => this.history.closeDayModal();
}
