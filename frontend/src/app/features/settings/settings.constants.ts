import { SegmentedToggleOption } from '@shared/ui/segmented-toggle/segmented-toggle.component';

export const WEEK_START_OPTIONS: readonly SegmentedToggleOption<0 | 1>[] = [
  { id: 0, label: 'sunday' },
  { id: 1, label: 'monday' },
];
