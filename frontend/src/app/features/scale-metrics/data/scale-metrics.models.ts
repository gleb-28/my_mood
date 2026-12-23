// A user-configured scale metric (what the user creates in Settings).
export interface ScaleMetric {
  id: string;
  label: string;
  min: number;
  max: number;
  icon: string; // Material icon name OR emoji
  color: string;
  isPreset: boolean;
  isEmoji: boolean; // True if 'icon' field contains an emoji
}

// The value a scale metric holds inside a mood entry (no settings data).
export interface ScaleMetricValue {
  scaleMetricId: string; // Links back to the ScaleMetric definition
  value: number; // The value the user selected
}

export const SCALE_METRIC_PRESETS: ScaleMetric[] = [
  {
    id: 'preset-stress',
    label: 'Stress',
    min: 1,
    max: 10,
    icon: 'waves',
    color: '#D9361E',
    isPreset: true,
    isEmoji: false,
  },
  {
    id: 'preset-energy',
    label: 'energy',
    min: 1,
    max: 10,
    icon: 'bolt',
    color: '#F2A900',
    isPreset: true,
    isEmoji: false,
  },
];

export const SCALE_METRIC_COLORS = [
  '#E65747',
  '#f97316',
  '#FF9808',
  '#637545',
  '#4ADD82',
  '#123458',
  '#9FA0FF',
  '#6061B6',
  '#FF6082',
  '#3A506B',
];
