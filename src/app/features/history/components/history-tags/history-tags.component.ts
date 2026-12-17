import { Component, input } from '@angular/core';
import { MoodEntry } from '@features/moods/data/mood.models';
import { Tag, TagGroup } from '@features/tags/data/tag.models';
import { TagGroupStatsComponent } from '@features/tags/tag-group-stats/tag-group-stats.component';

/**
 * Dumb tag-stats block for the History page.
 */
@Component({
  selector: 'app-history-tags',
  standalone: true,
  imports: [TagGroupStatsComponent],
  template: `
    @if (groups().length > 0) {
      <app-tag-group-stats [entries]="entries()" [groups]="groups()" [tags]="tags()" />
    }
  `,
})
export class HistoryTagsComponent {
  readonly entries = input.required<MoodEntry[]>();
  readonly groups = input<TagGroup[]>([]);
  readonly tags = input<Tag[]>([]);
}
