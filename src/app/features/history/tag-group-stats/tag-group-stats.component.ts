import { Component, input, computed, signal, inject } from '@angular/core';
import { Tag, TagGroup, TagWithStats, EXPANDED_TAGS_STORAGE_KEY } from '../../tags/data/tag.models';
import { MoodEntry } from '../../moods/data/mood.models';
import { LocalStorageService } from '../../../core/services/local-storage.service';
import { TagStatsCardComponent } from './tag-stats-card/tag-stats-card.component';

@Component({
  selector: 'app-tag-group-stats',
  imports: [TagStatsCardComponent],
  templateUrl: './tag-group-stats.component.html',
  styleUrl: './tag-group-stats.component.scss',
})
export class TagGroupStatsComponent {
  entries = input.required<MoodEntry[]>();
  groups = input.required<TagGroup[]>();
  tags = input.required<Tag[]>();

  private localStorage = inject(LocalStorageService);

  protected expandedTags = signal<Record<string, boolean>>(
    this.localStorage.getJSON<Record<string, boolean>>(EXPANDED_TAGS_STORAGE_KEY, {}),
  );

  protected tagStats = computed(() => {
    const groups = this.groups();
    const allTags = this.tags();
    const entries = this.entries();

    return groups.map((group) => {
      const groupTags = allTags.filter((t) => t.groupId === group.id);

      const tagsWithStats: TagWithStats[] = groupTags.map((tag) => {
        const usedEntries = entries.filter((e) => e.tags?.includes(tag.id));

        const sortedDates = usedEntries.map((e) => e.timestamp).sort((a, b) => a - b);

        return {
          ...tag,
          count: usedEntries.length,
          dates: sortedDates,
        };
      });

      tagsWithStats.sort((a, b) => b.count - a.count);
      return { group, tags: tagsWithStats };
    });
  });

  protected toggleTag(tagId: string) {
    this.expandedTags.update((current) => {
      const newState = { ...current, [tagId]: !current[tagId] };
      this.localStorage.setJSON(EXPANDED_TAGS_STORAGE_KEY, newState);
      return newState;
    });
  }
}
