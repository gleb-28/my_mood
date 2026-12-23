import { Pipe, PipeTransform } from '@angular/core';
import { HistoryRange } from '@features/history/data/history.models';

/** Human noun for a History range: 'week' | 'month' | 'year'. */
@Pipe({ name: 'historyRange', standalone: true })
export class HistoryRangePipe implements PipeTransform {
  transform(range: HistoryRange | null | undefined): string {
    return range ?? '';
  }
}
