import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TagGroup, TagWithStats } from '../../../tags/data/tag.models';
import { isSameDate } from '../../../../shared/helpers/date.helpers';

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
    return isSameDate(new Date(timestamp), new Date());
  }
}
