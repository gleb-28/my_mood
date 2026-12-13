import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TagGroup, TagWithStats } from '../../../../core/data/models';

@Component({
  selector: 'app-tag-stats-card',
  imports: [DatePipe],
  templateUrl: './tag-stats-card.component.html',
  styleUrl: './tag-stats-card.component.scss',
})
export class TagStatsCardComponent {
  group = input.required<TagGroup>();
  tags = input.required<TagWithStats[]>();

  expandedTags = input.required<Record<string, boolean>>();

  toggleTag = output<string>();

  protected isToday(timestamp: number): boolean {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    return date.getTime() === today.getTime();
  }
}
