import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { MOOD_SCALE, MoodEntry, MoodScore } from '@features/moods/data/mood.models';
import { countPercentage, moodCounts } from '../../data/history.stats';

/**
 * Dumb "Mood Count" block: one bar per mood score with count + percentage.
 * Takes the entries for the current period; computes counts itself.
 */
@Component({
  selector: 'app-mood-counts',
  standalone: true,
  templateUrl: './mood-counts.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './mood-counts.component.scss',
})
export class MoodCountsComponent {
  readonly entries = input.required<MoodEntry[]>();

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  protected counts = computed(() => moodCounts(this.entries()));
  protected percentage = (score: MoodScore) => countPercentage(this.counts(), score);
}
