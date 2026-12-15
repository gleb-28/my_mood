import { Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MOOD_SCALE, MoodEntry } from '../../../features/moods/data/mood.models';
import { ResolvedScaleMetric } from '../../../features/scale-metrics/data/scale-metrics.state';
import { CheckIn } from '../../../features/check-ins/data/check-in.models';
import { Tag, TagGroup } from '../../../features/tags/data/tag.models';
import { LoggedAtPipe } from '../../pipes/logged-at.pipe';
import { formatRelativeDay } from '../../helpers/date.helpers';

export type MoodCardSize = 's' | 'm';

/** A tag with its owning group, ready for display. */
export interface ResolvedTag {
  tag: Tag;
  group: TagGroup;
}

/**
 * Reusable, presentation-only mood entry card. It does not read any stores —
 * the parent resolves and passes in all display data.
 *
 * - `size="s"` (default): compact row used in the History log list —
 *   mood icon + date/logged-at, chips, note, optional delete button.
 * - `size="m"`: larger card used on the Log page for today's entry —
 *   labeled header with edit toggle, big mood icon, chips, note.
 */
@Component({
  selector: 'app-mood-entry-card',
  standalone: true,
  imports: [CommonModule, LoggedAtPipe],
  templateUrl: './mood-entry-card.component.html',
  styleUrl: './mood-entry-card.component.scss',
})
export class MoodEntryCardComponent {
  entry = input.required<MoodEntry>();
  size = input<MoodCardSize>('s');

  /** Resolved scale metrics for the entry (label/icon/color/value). */
  scaleMetrics = input<ResolvedScaleMetric[]>([]);
  /** Resolved check-ins for the entry. */
  checkIns = input<CheckIn[]>([]);
  /** Resolved tags for the entry (tag + owning group). */
  tags = input<ResolvedTag[]>([]);

  /** Show the "Today's Mood" header (size m) + edit button. */
  header = input<boolean>(false);
  /** Show a delete button (size s). */
  removable = input<boolean>(false);
  /** Label the status as "edit" vs "cancel edit" for the edit button. */
  editing = input<boolean>(false);

  edit = output<void>();
  remove = output<void>();

  protected readonly MOOD_SCALE = MOOD_SCALE;

  protected moodColor = computed(() => MOOD_SCALE[this.entry().score].color);
  protected moodIcon = computed(() => MOOD_SCALE[this.entry().score].icon);
  protected moodLabel = computed(() => MOOD_SCALE[this.entry().score].label);

  protected relativeDate = computed(() => formatRelativeDay(this.entry().timestamp));
}
