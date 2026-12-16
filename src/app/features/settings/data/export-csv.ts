import { MoodEntry, MOOD_SCALE } from '@features/moods/data/mood.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { Tag, TagGroup } from '@features/tags/data/tag.models';

/** Everything the CSV export needs to turn stored ids/values into labels. */
export interface CsvExportData {
  entries: MoodEntry[];
  scaleMetrics: ScaleMetric[];
  checkIns: CheckIn[];
  tagGroups: TagGroup[];
  tags: Tag[];
}

/** RFC 4180-ish CSV cell escaping. */
function escapeCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Local `YYYY-MM-DD` for a timestamp. */
function formatDate(timestamp: number): string {
  const d = new Date(timestamp);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Local `HH:MM` (24h) for a timestamp. */
function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Builds a human-readable CSV of all mood entries, one row per entry.
 *
 * Columns: date, weekday, logged at (datetime), mood, note, one column per
 * configured scale metric (value as `value/max`), one per check-in (yes/no),
 * and tags (`group: #tag` space-separated with their group).
 * Rows are sorted oldest → newest. Values are plain labels (no ids, colors or
 * icons) so the file opens cleanly in any spreadsheet app.
 */
export function buildEntriesCsv(data: CsvExportData): string {
  const { entries, scaleMetrics, checkIns, tagGroups, tags } = data;

  const headers = [
    'Date',
    'Weekday',
    'Logged At',
    'Mood',
    'Note',
    ...scaleMetrics.map((m) => m.label),
    ...checkIns.map((c) => c.label),
    'Tags',
  ];

  const metricIds = new Set(scaleMetrics.map((m) => m.id));
  const checkInIds = new Set(checkIns.map((c) => c.id));
  const tagById = new Map(tags.map((t) => [t.id, t]));
  const groupById = new Map(tagGroups.map((g) => [g.id, g]));

  const rows = [...entries]
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((entry) => {
      const metricValues = new Map(entry.scaleMetrics.map((v) => [v.scaleMetricId, v.value]));

      const metricCells = scaleMetrics.map((m) => {
        if (!metricIds.has(m.id)) return '';
        const value = metricValues.get(m.id);
        return value === undefined ? '' : `${value}/${m.max}`;
      });

      const checkInCells = checkIns.map((c) => {
        if (!checkInIds.has(c.id)) return '';
        return entry.checkIns.includes(c.id) ? 'yes' : 'no';
      });

      const tagCell = entry.tags
        .flatMap((tagId) => {
          const tag = tagById.get(tagId);
          if (!tag) return [];
          const group = groupById.get(tag.groupId);
          return [group ? `${group.label}: #${tag.label}` : `#${tag.label}`];
        })
        .join(' ');

      return [
        formatDate(entry.timestamp),
        WEEKDAYS[new Date(entry.timestamp).getDay()],
        `${formatDate(entry.timestamp)} ${formatTime(entry.loggedAt)}`,
        MOOD_SCALE[entry.score]?.label ?? String(entry.score),
        entry.note ?? '',
        ...metricCells,
        ...checkInCells,
        tagCell,
      ];
    });

  const lines = [headers, ...rows].map((row) => row.map(escapeCell).join(','));
  // Trailing newline so tools that expect line-terminated records are happy.
  return lines.join('\r\n') + '\r\n';
}
