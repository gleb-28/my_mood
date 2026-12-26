import { Component, input, computed, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { Tag, TagGroup, EXPANDED_TAGS_STORAGE_KEY } from '@features/tags/data/tag.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import { LocalStorageService } from '@core/services/local-storage.service';
import { TagStatsCardComponent } from './tag-stats-card/tag-stats-card.component';
import { buildTagStats } from '@features/history/data/history.stats';
import { HistoryRange } from '@features/history/data/history.models';

@Component({
  selector: 'app-tag-group-stats',
  imports: [TagStatsCardComponent],
  templateUrl: './tag-group-stats.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tag-group-stats.component.scss',
})
export class TagGroupStatsComponent {
  entries = input.required<MoodEntry[]>();
  groups = input.required<TagGroup[]>();
  tags = input.required<Tag[]>();
  range = input<HistoryRange>('month');
  currentMonth = input<Date>(new Date());

  private localStorage = inject(LocalStorageService);

  protected expandedTags = signal<Record<string, boolean>>(
    this.localStorage.getJSON<Record<string, boolean>>(EXPANDED_TAGS_STORAGE_KEY, {}),
  );

  protected tagStats = computed(() => buildTagStats(this.entries(), this.groups(), this.tags()));

  protected toggleTag(tagId: string) {
    this.expandedTags.update((current) => {
      const newState = { ...current, [tagId]: !current[tagId] };
      this.localStorage.setJSON(EXPANDED_TAGS_STORAGE_KEY, newState);
      return newState;
    });
  }
}
