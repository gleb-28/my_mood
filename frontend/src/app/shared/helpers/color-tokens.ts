/**
 * CSS custom-property tokens for user-configurable colors (scale metrics,
 * check-ins and tag groups). The concrete values live in
 * `src/styles/_variables.scss` and switch with the system color scheme.
 */
export const METRIC_COLOR_TOKENS: readonly string[] = [
  'var(--metric-color-1)',
  'var(--metric-color-2)',
  'var(--metric-color-3)',
  'var(--metric-color-4)',
  'var(--metric-color-5)',
  'var(--metric-color-6)',
  'var(--metric-color-7)',
  'var(--metric-color-8)',
  'var(--metric-color-9)',
  'var(--metric-color-10)',
];

export const TAG_GROUP_COLOR_TOKENS: readonly string[] = [
  'var(--tag-group-color-1)',
  'var(--tag-group-color-2)',
  'var(--tag-group-color-3)',
  'var(--tag-group-color-4)',
  'var(--tag-group-color-5)',
  'var(--tag-group-color-6)',
  'var(--tag-group-color-7)',
  'var(--tag-group-color-8)',
  'var(--tag-group-color-9)',
];

export const SCALE_METRIC_PRESET_COLORS = {
  stress: 'var(--metric-preset-stress)',
  energy: 'var(--metric-preset-energy)',
} as const;

const LEGACY_METRIC_COLOR_MAP: Record<string, string> = {
  '#e65747': METRIC_COLOR_TOKENS[0],
  '#f97316': METRIC_COLOR_TOKENS[1],
  '#ff9808': METRIC_COLOR_TOKENS[2],
  '#637545': METRIC_COLOR_TOKENS[3],
  '#4add82': METRIC_COLOR_TOKENS[4],
  '#123458': METRIC_COLOR_TOKENS[5],
  '#9fa0ff': METRIC_COLOR_TOKENS[6],
  '#6061b6': METRIC_COLOR_TOKENS[7],
  '#ff6082': METRIC_COLOR_TOKENS[8],
  '#3a506b': METRIC_COLOR_TOKENS[9],
  '#d9361e': SCALE_METRIC_PRESET_COLORS.stress,
  '#f2a900': SCALE_METRIC_PRESET_COLORS.energy,
};

const LEGACY_TAG_GROUP_COLOR_MAP: Record<string, string> = {
  '#b03426': TAG_GROUP_COLOR_TOKENS[0],
  '#d1600f': TAG_GROUP_COLOR_TOKENS[1],
  '#d37f08': TAG_GROUP_COLOR_TOKENS[2],
  '#637545': TAG_GROUP_COLOR_TOKENS[3],
  '#2ca85b': TAG_GROUP_COLOR_TOKENS[4],
  '#9fa0ff': TAG_GROUP_COLOR_TOKENS[5],
  '#6061b6': TAG_GROUP_COLOR_TOKENS[6],
  '#bf3956': TAG_GROUP_COLOR_TOKENS[7],
  '#123458': TAG_GROUP_COLOR_TOKENS[8],
};

function normalizeLegacyColor(color: string, legacyMap: Record<string, string>): string {
  if (typeof color !== 'string') return color;
  const trimmed = color.trim();
  return legacyMap[trimmed.toLowerCase()] ?? trimmed;
}

/** Maps well-known legacy scale-metric / check-in hex colors to theme tokens. */
export function normalizeMetricColor(color: string): string {
  return normalizeLegacyColor(color, LEGACY_METRIC_COLOR_MAP);
}

/** Maps well-known legacy tag group hex colors to theme tokens. */
export function normalizeTagGroupColor(color: string): string {
  return normalizeLegacyColor(color, LEGACY_TAG_GROUP_COLOR_MAP);
}
