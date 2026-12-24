import { MoodEntry } from '@features/moods/data/mood.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { Tag, TagGroup } from '@features/tags/data/tag.models';
import { AppSettings } from './app-settings.models';

/** Current backup file format version. */
export const BACKUP_VERSION = 2;

/**
 * Full backup document written by export and accepted by import.
 *
 * Version 2 files created before sync support may omit `updatedAt`/`isDeleted`
 * on records; import normalizes them while preserving valid metadata from newer
 * backups.
 */
export interface BackupData {
  version: number;
  exportedAt: number;
  entries: MoodEntry[];
  scaleMetrics: ScaleMetric[];
  checkIns: CheckIn[];
  tagGroups: TagGroup[];
  tags: Tag[];
  appSettings: AppSettings;
}
