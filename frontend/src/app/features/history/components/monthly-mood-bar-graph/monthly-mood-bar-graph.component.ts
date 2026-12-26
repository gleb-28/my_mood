import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { moodColorForAverage, MoodEntry } from '@features/moods/data/mood.models';
import { buildMonthlyAverageMood, MonthlyMoodAverage } from '../../data/history.stats';

/**
 * Year-view bar graph: one bar per month showing that month's average daily mood,
 * colored by the mood scale. Pairs with the daily mood line graph.
 */
@Component({
  selector: 'app-monthly-mood-bar-graph',
  standalone: true,
  templateUrl: './monthly-mood-bar-graph.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './monthly-mood-bar-graph.component.scss',
})
export class MonthlyMoodBarGraphComponent {
  readonly entries = input.required<MoodEntry[]>();
  readonly currentMonth = input.required<Date>();

  protected months = computed(() => buildMonthlyAverageMood(this.entries(), this.currentMonth()));

  protected totalCount = computed(() => this.months().reduce((sum, month) => sum + month.count, 0));

  protected formatAverage(month: MonthlyMoodAverage): string {
    return month.average === null ? '–' : month.average.toFixed(1);
  }

  protected barHeight(month: MonthlyMoodAverage): string {
    if (month.average === null) return '0%';
    return `${Math.max((month.average / 5) * 100, 4)}%`;
  }

  protected barColor(month: MonthlyMoodAverage): string {
    if (month.average === null) return 'var(--border-color)';
    return moodColorForAverage(month.average);
  }

  protected monthTitle(month: MonthlyMoodAverage): string {
    if (month.average === null) return `${month.month}: no data`;
    return `${month.month}: ${month.average.toFixed(1)} avg (${month.count} ${
      month.count === 1 ? 'day' : 'days'
    })`;
  }
}
