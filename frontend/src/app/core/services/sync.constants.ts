/** Device-local sync configuration (never synced and never included in backups). */
export interface SyncConfig {
  readonly enabled: boolean;
  readonly apiKey: string;
  /** Backend API base URL; defaults to the same-origin `/api` Nginx proxy. */
  readonly apiBaseUrl: string;
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  enabled: false,
  apiKey: '',
  apiBaseUrl: '/api',
};

export const SYNC_CONFIG_KEY = 'my_mood_sync_config';
export const SYNC_STATE_KEY = 'my_mood_sync_state';
export const SYNC_STATE_VERSION = 3;
export const LOCAL_CHANGE_SYNC_DELAY_MS = 1000;
export const RETRY_BASE_DELAY_MS = 2000;
export const RETRY_MAX_DELAY_MS = 60000;
export const RETRY_JITTER_RATIO = 0.2;
