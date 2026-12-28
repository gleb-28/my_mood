import { HistoryRange } from '@features/history/data/history.models';

/** Range-specific copy/icon for the shared period subpage. */
export const RANGE_META: Record<HistoryRange, { icon: string; emptyLog: string }> = {
  week: { icon: 'date_range', emptyLog: 'No moods logged this week.' },
  month: { icon: 'calendar_month', emptyLog: 'No moods logged this month.' },
  year: { icon: 'calendar_view_month', emptyLog: 'No moods logged this year.' },
};
