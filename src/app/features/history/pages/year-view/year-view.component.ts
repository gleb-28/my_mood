import { Component } from '@angular/core';
import { HistoryPlaceholderComponent } from '../../components/history-placeholder/history-placeholder.component';

/**
 * Year subpage of History (lazy-loaded route child). Placeholder for now.
 */
@Component({
  selector: 'app-history-year-view',
  standalone: true,
  imports: [HistoryPlaceholderComponent],
  template: `
    <app-history-placeholder
      icon="calendar_view_month"
      title="year view"
      hint="yearly history is coming soon"
    />
  `,
})
export class YearViewComponent {}
