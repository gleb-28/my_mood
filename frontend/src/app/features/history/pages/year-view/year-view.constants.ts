import { HeatmapLayout } from '@features/history/data/history.models';
import { SegmentedToggleOption } from '@shared/ui/segmented-toggle/segmented-toggle.component';

export const HEATMAP_LAYOUT_OPTIONS: readonly SegmentedToggleOption<HeatmapLayout>[] = [
  { id: 'weeks', label: 'weeks', icon: 'vertical_distribute' },
  { id: 'months', label: 'months', icon: 'horizontal_distribute' },
];
