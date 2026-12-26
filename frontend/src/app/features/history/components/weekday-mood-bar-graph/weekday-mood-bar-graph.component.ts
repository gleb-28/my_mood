import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { moodColorForAverage, MoodEntry } from '@features/moods/data/mood.models';
import { AppSettingsState } from '@features/settings/data/app-settings.state';
import { buildWeekdayAverageMood, WeekdayMoodAverage } from '../../data/history.stats';

/**
 * Year-view bar graph: one bar per weekday (ordered from the configured week start)
 * showing the average mood logged on that weekday across the year.
 */
@Component({
  selector: 'app-weekday-mood-bar-graph',
  standalone: true,
  templateUrl: './weekday-mood-bar-graph.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './weekday-mood-bar-graph.component.scss',
})
export class WeekdayMoodBarGraphComponent {
  readonly entries = input.required<MoodEntry[]>();
  readonly currentMonth = input.required<Date>();

  private settingsState = inject(AppSettingsState);

  protected days = computed(() =>
    buildWeekdayAverageMood(this.entries(), this.currentMonth(), this.settingsState.weekStartDay()),
  );

  protected totalCount = computed(() => this.days().reduce((sum, day) => sum + day.count, 0));

  protected formatAverage(day: WeekdayMoodAverage): string {
    return day.average === null ? '–' : day.average.toFixed(1);
  }

  protected barHeight(day: WeekdayMoodAverage): string {
    if (day.average === null) return '0%';
    return `${Math.max((day.average / 5) * 100, 4)}%`;
  }

  protected barColor(day: WeekdayMoodAverage): string {
    if (day.average === null) return 'var(--border-color)';
    return moodColorForAverage(day.average);
  }

  protected dayTitle(day: WeekdayMoodAverage): string {
    if (day.average === null) return `${day.day}: no data`;
    return `${day.day}: ${day.average.toFixed(1)} avg (${day.count} ${
      day.count === 1 ? 'day' : 'days'
    })`;
  }
}
