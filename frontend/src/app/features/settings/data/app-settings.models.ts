import { SyncInput, SyncMeta } from '@core/data/sync.models';

export interface AppSettings extends SyncMeta {
  id: 'singleton'; // Always a single settings document
  weekStartDay: 0 | 1; // 0 = Sunday, 1 = Monday
}

export type AppSettingsInput = SyncInput<AppSettings>;

// `updatedAt: 0` marks the in-memory default as never persisted. Saving stamps
// a real timestamp in the repository; importing/exporting normalizes it.
export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'singleton',
  weekStartDay: 1, // Default to Monday
  updatedAt: 0,
  isDeleted: false,
};

export const SETTINGS_ID: AppSettings['id'] = 'singleton';
