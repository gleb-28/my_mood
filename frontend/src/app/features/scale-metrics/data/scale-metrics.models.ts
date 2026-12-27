import { SyncInput, SyncMeta } from '@core/data/sync.models';
import { METRIC_COLOR_TOKENS, SCALE_METRIC_PRESET_COLORS } from '@shared/helpers/color-tokens';

// A user-configured scale metric (what the user creates in Settings).
export interface ScaleMetric extends SyncMeta {
  id: string;
  label: string;
  min: number;
  max: number;
  icon: string; // Material icon name OR emoji
  color: string;
  isPreset: boolean;
  isEmoji: boolean; // True if 'icon' field contains an emoji
}

/** A new or edited scale metric before the repository stamps sync metadata. */
export type ScaleMetricInput = SyncInput<ScaleMetric>;

// The value a scale metric holds inside a mood entry (no settings data).
export interface ScaleMetricValue {
  scaleMetricId: string; // Links back to the ScaleMetric definition
  value: number; // The value the user selected
}

export const SCALE_METRIC_PRESETS: readonly ScaleMetricInput[] = [
  {
    id: 'preset-stress',
    label: 'Stress',
    min: 1,
    max: 10,
    icon: 'waves',
    color: SCALE_METRIC_PRESET_COLORS.stress,
    isPreset: true,
    isEmoji: false,
  },
  {
    id: 'preset-energy',
    label: 'energy',
    min: 1,
    max: 10,
    icon: 'bolt',
    color: SCALE_METRIC_PRESET_COLORS.energy,
    isPreset: true,
    isEmoji: false,
  },
];

export const SCALE_METRIC_COLORS = METRIC_COLOR_TOKENS;
