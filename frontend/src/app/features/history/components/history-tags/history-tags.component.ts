import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { MoodEntry } from '@features/moods/data/mood.models';
import { Tag, TagGroup } from '@features/tags/data/tag.models';
import { TagGroupStatsComponent } from '@features/tags/tag-group-stats/tag-group-stats.component';
import { HistoryRange } from '../../data/history.models';

/**
 * Dumb tag-stats block for the History page.
 */
@Component({
  selector: 'app-history-tags',
  standalone: true,
  imports: [TagGroupStatsComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (groups().length > 0) {
      <app-tag-group-stats
        [entries]="entries()"
        [groups]="groups()"
        [tags]="tags()"
        [range]="range()"
        [currentMonth]="currentMonth()"
      />
    }
  `,
})
export class HistoryTagsComponent {
  readonly entries = input.required<MoodEntry[]>();
  readonly groups = input<TagGroup[]>([]);
  readonly tags = input<Tag[]>([]);
  readonly range = input<HistoryRange>('month');
  readonly currentMonth = input<Date>(new Date());
}
