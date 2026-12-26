import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { MoodEntry } from '@features/moods/data/mood.models';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { MoodEntryCardComponent } from '@shared/ui/card/mood-entry-card.component';
import { LoadOnViewportDirective } from '@shared/directives/load-on-viewport.directive';
import { SpinnerComponent } from '@shared/ui/spinner/spinner.component';

/**
 * History log list: compact entry cards, resolves metrics/check-ins/tags itself so the
 * parent only passes entries. The spinner footer is lazy-loaded via `appLoadOnViewport`.
 */
@Component({
  selector: 'app-history-log',
  standalone: true,
  imports: [MoodEntryCardComponent, LoadOnViewportDirective, SpinnerComponent],
  templateUrl: './history-log.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './history-log.component.scss',
})
export class HistoryLogComponent {
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);

  /** Entries currently rendered (already sliced to the visible page). */
  readonly entries = input.required<MoodEntry[]>();
  /** True when more entries exist beyond the rendered ones. */
  readonly hasMore = input<boolean>(false);
  /** Empty-state copy, e.g. "No moods logged this month." */
  readonly emptyText = input<string>('No moods logged.');

  readonly remove = output<MoodEntry>();
  readonly loadMore = output<void>();

  protected resolveScaleMetrics = (entry: MoodEntry) =>
    this.scaleMetricsState.resolve(entry.scaleMetrics);
  protected resolveCheckIns = (entry: MoodEntry) => this.checkInsState.resolve(entry.checkIns);
  protected resolveTags = (entry: MoodEntry) => this.tagsState.resolve(entry.tags);
}
