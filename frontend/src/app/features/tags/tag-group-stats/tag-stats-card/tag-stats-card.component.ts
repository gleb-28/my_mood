import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TagGroup, TagWithStats } from '@features/tags/data/tag.models';
import { HistoryRange } from '@features/history/data/history.models';
import { monthlyCountsFromTimestamps } from '@features/history/data/history.stats';
import { MonthlyActivityBarGraphComponent } from '@features/history/components/monthly-activity-bar-graph/monthly-activity-bar-graph.component';
import { isSameDate } from '@shared/helpers/date.helpers';

@Component({
  selector: 'app-tag-stats-card',
  imports: [DatePipe, MonthlyActivityBarGraphComponent],
  templateUrl: './tag-stats-card.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tag-stats-card.component.scss',
})
export class TagStatsCardComponent {
  group = input.required<TagGroup>();
  tags = input.required<TagWithStats[]>();

  expandedTags = input.required<Record<string, boolean>>();
  range = input<HistoryRange>('month');
  currentMonth = input<Date>(new Date());

  toggleTag = output<string>();

  protected isToday(timestamp: number): boolean {
    return isSameDate(new Date(timestamp), new Date());
  }

  protected monthlyCounts(tag: TagWithStats): number[] {
    return monthlyCountsFromTimestamps(tag.dates, this.currentMonth().getFullYear());
  }

  protected onTagClick(tag: TagWithStats): void {
    if (this.range() === 'year' || tag.count === 0) return;
    this.toggleTag.emit(tag.id);
  }
}
