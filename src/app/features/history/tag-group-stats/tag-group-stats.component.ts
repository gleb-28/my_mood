import { Component, input, computed, signal } from '@angular/core';
import {
  Tag,
  TagGroup,
  MoodEntry,
  EXPANDED_TAGS_STORAGE_KEY,
  TagWithStats,
} from '../../../core/data/models';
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

  protected expandedTags = signal<Record<string, boolean>>(this.loadExpandedTags());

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
      localStorage.setItem(EXPANDED_TAGS_STORAGE_KEY, JSON.stringify(newState));
      return newState;
    });
  }

  private loadExpandedTags(): Record<string, boolean> {
    try {
      const stored = localStorage.getItem(EXPANDED_TAGS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }
}
