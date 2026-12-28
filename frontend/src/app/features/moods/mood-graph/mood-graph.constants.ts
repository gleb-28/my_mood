import { MoodScore } from '@features/moods/data/mood.models';

/** SVG namespace used for the generated mood gradient elements. */
export const MOOD_GRAPH_SVG_NS = 'http://www.w3.org/2000/svg';

/** Prefix for per-instance SVG gradient ids (kept unique across charts). */
export const MOOD_GRAPH_GRADIENT_ID_PREFIX = 'mood-graph-gradient';

/** Chartist selectors for the first (only) mood graph series. */
export const MOOD_GRAPH_SERIES_SELECTOR = '.ct-series-a';
export const MOOD_GRAPH_POINT_SELECTOR = `${MOOD_GRAPH_SERIES_SELECTOR} .ct-point`;
export const MOOD_GRAPH_LINE_SELECTOR = `${MOOD_GRAPH_SERIES_SELECTOR} .ct-line`;
export const MOOD_GRAPH_AREA_SELECTOR = `${MOOD_GRAPH_SERIES_SELECTOR} .ct-area`;

/** Mood graph axis bounds, ticks and padding. */
export const MOOD_GRAPH_LOW = 0.5;
export const MOOD_GRAPH_HIGH = 5.5;
export const MOOD_GRAPH_Y_TICKS: readonly MoodScore[] = [1, 2, 3, 4, 5];
export const MOOD_GRAPH_CHART_PADDING = { top: 0, right: 18, bottom: 0, left: 0 };
