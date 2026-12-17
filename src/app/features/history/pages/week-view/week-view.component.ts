import { Component } from '@angular/core';
import { HistoryPlaceholderComponent } from '../../components/history-placeholder/history-placeholder.component';

/**
 * Week subpage of History (lazy-loaded route child). Placeholder for now.
 */
@Component({
  selector: 'app-history-week-view',
  standalone: true,
  imports: [HistoryPlaceholderComponent],
  template: `
    <app-history-placeholder
      icon="date_range"
      title="week view"
      hint="weekly history is coming soon"
    />
  `,
})
export class WeekViewComponent {}
