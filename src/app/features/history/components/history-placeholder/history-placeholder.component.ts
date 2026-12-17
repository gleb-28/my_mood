import { Component, input } from '@angular/core';

/**
 * Placeholder body for History subpages that are not implemented yet (week, year).
 */
@Component({
  selector: 'app-history-placeholder',
  standalone: true,
  template: `
    <div class="empty-state">
      <span class="material-icons g-emoji-large">{{ icon() }}</span>
      <p class="placeholder-title">{{ title() }}</p>
      <p class="placeholder-hint">{{ hint() }}</p>
    </div>
  `,
  styles: `
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 3rem 1rem;
      color: var(--text-secondary);

      .g-emoji-large {
        font-size: 3rem;
        margin-bottom: 1rem;
      }

      p {
        margin: 0.25rem 0;
      }

      .placeholder-title {
        font-weight: 700;
        color: var(--text-primary);
      }

      .placeholder-hint {
        font-size: 0.9rem;
      }
    }
  `,
})
export class HistoryPlaceholderComponent {
  readonly icon = input('construction');
  readonly title = input('coming soon');
  readonly hint = input('');
}
