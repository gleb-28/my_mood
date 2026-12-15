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
 * v2 adds the settings stores (scale metrics, check-ins, tags, app settings).
 * v1 (entries only, no settings) is still accepted on import.
 */
export interface BackupData {
  version: number;
  exportedAt: number;
  entries: MoodEntry[];
  scaleMetrics?: ScaleMetric[];
  checkIns?: CheckIn[];
  tagGroups?: TagGroup[];
  tags?: Tag[];
  appSettings?: AppSettings;
}
