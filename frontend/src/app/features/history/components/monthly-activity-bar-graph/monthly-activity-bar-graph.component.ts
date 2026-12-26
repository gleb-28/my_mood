import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';

const MONTH_LABELS = Array.from({ length: 12 }, (_, month) =>
  new Date(2024, month, 1).toLocaleDateString(undefined, { month: 'short' }),
);

/**
 * Compact bar graph of activity counts per month (Jan–Dec). Used in the year view
 * for check-ins and tags instead of the long day strip.
 */
@Component({
  selector: 'app-monthly-activity-bar-graph',
  standalone: true,
  templateUrl: './monthly-activity-bar-graph.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './monthly-activity-bar-graph.component.scss',
})
export class MonthlyActivityBarGraphComponent {
  readonly counts = input.required<number[]>();
  readonly color = input<string>('var(--accent)');

  protected months = computed(() =>
    MONTH_LABELS.map((label, index) => ({ label, count: this.counts()[index] ?? 0 })),
  );

  protected maxCount = computed(() => Math.max(...this.months().map((m) => m.count), 1));

  protected barHeight(count: number): string {
    if (count <= 0) return '0%';
    return `${Math.max((count / this.maxCount()) * 100, 6)}%`;
  }

  protected barTitle(month: { label: string; count: number }): string {
    return `${month.label}: ${month.count} ${month.count === 1 ? 'day' : 'days'}`;
  }
}
