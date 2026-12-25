import { MoodEntry } from '@features/moods/data/mood.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { Tag, TagGroup } from '@features/tags/data/tag.models';
import { AppSettings } from '@features/settings/data/app-settings.models';
import { SyncMeta, normalizeSyncMeta } from './sync.models';

/** Grouped request/response body exchanged with `/api/sync`. */
export interface SyncPayload {
  moods: MoodEntry[];
  scaleMetrics: ScaleMetric[];
  checkIns: CheckIn[];
  tags: Tag[];
  tagGroups: TagGroup[];
  appSettings: AppSettings[];
  /** Global clear-all timestamp (Unix ms); 0/absent when never cleared. */
  clearedAt?: number;
  /** Clear marker the pushing client has already applied (request only). */
  knownClearedAt?: number;
  /** Server-wide change revision at the time of the pull response. */
  cursor?: number;
  /** Stable id of the server database, used to detect a server reset. */
  epoch?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRecords<T extends SyncMeta>(value: unknown): T[] {
  if (!Array.isArray(value)) throw new Error('invalid sync response');

  return value.map((item) => {
    if (!isRecord(item)) throw new Error('invalid sync response');

    const id = item['id'];
    const updatedAt = item['updatedAt'];
    const isDeleted = item['isDeleted'];
    if (typeof id !== 'string' || id.trim() === '') {
      throw new Error('invalid sync response');
    }
    if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || updatedAt <= 0) {
      throw new Error('invalid sync response');
    }
    if (isDeleted !== undefined && typeof isDeleted !== 'boolean') {
      throw new Error('invalid sync response');
    }

    return { ...normalizeSyncMeta(item, updatedAt), dirty: false } as unknown as T;
  });
}

/** Validates the grouped payload shape and normalizes missing sync metadata. */
export function parseSyncPayload(value: unknown): SyncPayload {
  if (!isRecord(value)) throw new Error('invalid sync response');

  const rawClearedAt = value['clearedAt'];
  if (
    rawClearedAt !== undefined &&
    (typeof rawClearedAt !== 'number' || !Number.isFinite(rawClearedAt) || rawClearedAt < 0)
  ) {
    throw new Error('invalid sync response');
  }
  const rawCursor = value['cursor'];
  if (
    rawCursor !== undefined &&
    (typeof rawCursor !== 'number' || !Number.isFinite(rawCursor) || rawCursor < 0)
  ) {
    throw new Error('invalid sync response');
  }
  const rawEpoch = value['epoch'];
  if (rawEpoch !== undefined && typeof rawEpoch !== 'string') {
    throw new Error('invalid sync response');
  }

  return {
    moods: parseRecords<MoodEntry>(value['moods']),
    scaleMetrics: parseRecords<ScaleMetric>(value['scaleMetrics']),
    checkIns: parseRecords<CheckIn>(value['checkIns']),
    tags: parseRecords<Tag>(value['tags']),
    tagGroups: parseRecords<TagGroup>(value['tagGroups']),
    appSettings: parseRecords<AppSettings>(value['appSettings']),
    clearedAt: typeof rawClearedAt === 'number' ? rawClearedAt : 0,
    cursor: typeof rawCursor === 'number' ? rawCursor : 0,
    epoch: typeof rawEpoch === 'string' ? rawEpoch : '',
  };
}
