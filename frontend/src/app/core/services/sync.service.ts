import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '@core/services/auth.service';
import { LocalStorageService } from '@core/services/local-storage.service';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { SyncRepository } from '@core/data/sync.repository';
import { observeSyncTimestamp } from '@core/data/sync.models';
import { environment } from '../../../environments/environment';
import { SyncPayload, parseSyncPayload } from '@core/data/sync.payload';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { AppSettingsState } from '@features/settings/data/app-settings.state';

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

export type SyncStatus = 'disabled' | 'idle' | 'syncing' | 'error';

const SYNC_CONFIG_KEY = 'my_mood_sync_config';
const SYNC_STATE_KEY = 'my_mood_sync_state';
const LEGACY_PENDING_CLEAR_KEY = 'my_mood_pending_clear_at';
const SYNC_STATE_VERSION = 3;
const LOCAL_CHANGE_SYNC_DELAY_MS = 1000;

interface SyncCursorState {
  version: number;
  /** Latest server change revision incorporated locally. */
  cursor: number;
  lastSyncedAt: number | null;
  /** Stable epoch of the server database the cursor belongs to. */
  epoch: string;
}

function defaultCursorState(): SyncCursorState {
  return { version: SYNC_STATE_VERSION, cursor: 0, lastSyncedAt: null, epoch: '' };
}

function normalizeApiBaseUrl(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_SYNC_CONFIG.apiBaseUrl;
  const trimmed = value.trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_SYNC_CONFIG.apiBaseUrl;
}

function normalizeConfig(input: Partial<SyncConfig> | null | undefined): SyncConfig {
  return {
    enabled: input?.enabled === true,
    apiKey: typeof input?.apiKey === 'string' ? input.apiKey.trim() : '',
    apiBaseUrl: normalizeApiBaseUrl(input?.apiBaseUrl),
  };
}

function isSameConfig(a: SyncConfig, b: SyncConfig): boolean {
  return a.enabled === b.enabled && a.apiKey === b.apiKey && a.apiBaseUrl === b.apiBaseUrl;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function hasAnyRecords(payload: SyncPayload): boolean {
  return (
    payload.moods.length > 0 ||
    payload.scaleMetrics.length > 0 ||
    payload.checkIns.length > 0 ||
    payload.tags.length > 0 ||
    payload.tagGroups.length > 0 ||
    payload.appSettings.length > 0
  );
}

/**
 * Local-first sync client for `/api/sync`.
 *
 * Routine cycles (local edits, sign-in, reconnect) are incremental: they pull
 * server revisions after the stored cursor and push only dirty local records,
 * so editing one entry transfers one record, not the whole dataset. Revisions
 * are assigned by the server, so records uploaded later with older client
 * timestamps (clock skew) are never skipped. The server database epoch detects
 * a reset/replaced backend database even if its revision counter already moved.
 *
 * Full reconciliation cycles (startup, manual Sync now, enabling/changing sync
 * config) pull everything and push a complete snapshot to repair both sides.
 *
 * A global clear marker (`clearedAt`) propagates "Clear all data" across
 * devices, including records this device has never seen. The marker is stored
 * in IndexedDB together with local records, and the backend physically deletes
 * cleared rows and rejects pushes from clients that have not seen the marker.
 *
 * All operations are no-ops while sync is disabled.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private storage = inject(LocalStorageService);
  private auth = inject(AuthService);
  private syncRepository = inject(SyncRepository);
  private syncTrigger = inject(SyncTriggerService);
  private document = inject(DOCUMENT);
  private destroyRef = inject(DestroyRef);

  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);
  private appSettingsState = inject(AppSettingsState);

  private _config = signal<SyncConfig>(DEFAULT_SYNC_CONFIG);
  private _status = signal<SyncStatus>('disabled');
  private _cursor = signal(0);
  private _lastSyncedAt = signal<number | null>(null);
  private _error = signal<string | null>(null);

  readonly config = this._config.asReadonly();
  readonly status = this._status.asReadonly();
  readonly cursor = this._cursor.asReadonly();
  readonly lastSyncedAt = this._lastSyncedAt.asReadonly();
  readonly error = this._error.asReadonly();
  readonly enabled = computed(() => this._config().enabled);
  readonly isSyncing = computed(() => this._status() === 'syncing');

  private activeSync: Promise<boolean> | null = null;
  private syncAgain = false;
  private pendingFullSync = false;
  private activeController: AbortController | null = null;
  private generation = 0;
  private destroyed = false;
  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private lastSeenChange = 0;
  private lastAuthState = this.auth.isAuthenticated();
  private serverEpoch = '';
  private legacyMigration: Promise<void> = Promise.resolve();

  constructor() {
    if (!environment.syncEnabled) return;

    const config = this.loadConfig();
    const state = this.loadCursorState();
    this._config.set(config);
    this._cursor.set(state.cursor);
    this._lastSyncedAt.set(state.lastSyncedAt);
    this.serverEpoch = state.epoch;
    this._status.set(config.enabled ? 'idle' : 'disabled');

    // Migrate the pre-IDB pending-clear key (if any) and raise the logical
    // clock above any stored clear marker so new edits sort after it.
    const legacyPending = this.takeLegacyPendingClear();
    if (legacyPending > 0) {
      observeSyncTimestamp(legacyPending);
      this.legacyMigration = this.syncRepository
        .markLocalClear(legacyPending)
        .then(() => undefined)
        .catch(() => undefined);
    }
    void this.syncRepository
      .getClearState()
      .then((clear) => observeSyncTimestamp(Math.max(clear.appliedClearAt, clear.pendingClearAt)))
      .catch(() => undefined);

    this.lastSeenChange = this.syncTrigger.version();
    effect(() => {
      const version = this.syncTrigger.version();
      if (version === this.lastSeenChange) return;
      this.lastSeenChange = version;
      this.scheduleSync();
    });

    // Signing out aborts any active cycle; signing back in resumes sync when enabled.
    effect(() => {
      const authenticated = this.auth.isAuthenticated();
      if (authenticated === this.lastAuthState) return;
      this.lastAuthState = authenticated;
      this.invalidateActiveSync();
      this.clearSyncTimer();
      this._error.set(null);
      if (!authenticated) {
        if (this._config().enabled) this._status.set('idle');
        return;
      }
      if (this._config().enabled) {
        this._status.set('idle');
        void this.startSync(false);
      }
    });

    const window = this.document.defaultView;
    const handleOnline = () => {
      void this.startSync(false);
    };
    window?.addEventListener('online', handleOnline);

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.syncAgain = false;
      this.invalidateActiveSync();
      this.clearSyncTimer();
      window?.removeEventListener('online', handleOnline);
    });
  }

  /**
   * Updates device-local sync config. Enabling sync, or changing the API key /
   * base URL, aborts any in-flight request and starts a full sync when valid.
   * Changing the server URL resets the stored cursor state for the new server.
   */
  updateConfig(patch: Partial<SyncConfig>): void {
    if (!environment.syncEnabled || this.destroyed) return;
    const previous = this._config();
    const next = normalizeConfig({ ...previous, ...patch });
    if (isSameConfig(previous, next)) return;

    const endpointChanged = next.apiBaseUrl !== previous.apiBaseUrl;
    const credentialsChanged = endpointChanged || next.apiKey !== previous.apiKey;
    const shouldCancel = !next.enabled || credentialsChanged;

    if (shouldCancel) this.invalidateActiveSync();

    this._config.set(next);
    this.storage.setJSON(SYNC_CONFIG_KEY, next);

    if (endpointChanged) {
      this.setCursorState(0, null, '');
    }

    if (!next.enabled) {
      this.clearSyncTimer();
      this._status.set('disabled');
      this._error.set(null);
      return;
    }

    if (this._status() === 'disabled' || credentialsChanged) {
      this._status.set('idle');
      this._error.set(null);
    }

    if ((!previous.enabled || credentialsChanged) && next.apiKey) {
      void this.syncNow();
    }
  }

  /** Runs a full pull-merge-push reconciliation (manual repair / config change). */
  syncNow(): Promise<boolean> {
    return this.startSync(true);
  }

  /** Runs the lightweight incremental cycle used after app startup hydration. */
  syncAfterStartup(): Promise<boolean> {
    return this.startSync(false);
  }

  private startSync(full: boolean): Promise<boolean> {
    if (!environment.syncEnabled || this.destroyed || !this.auth.isAuthenticated()) {
      return Promise.resolve(false);
    }
    const config = this._config();
    if (!config.enabled) return Promise.resolve(false);
    if (!config.apiKey) {
      this._error.set('api key is required for sync');
      this._status.set('error');
      return Promise.resolve(false);
    }

    if (full) this.pendingFullSync = true;

    if (this.activeSync) {
      this.syncAgain = true;
      return this.activeSync;
    }

    let tracked!: Promise<boolean>;
    tracked = this.runSyncLoop().finally(() => {
      if (this.activeSync === tracked) this.activeSync = null;
    });
    this.activeSync = tracked;
    return tracked;
  }

  /** Schedules a debounced incremental sync after local data changes. */
  scheduleSync(delayMs = LOCAL_CHANGE_SYNC_DELAY_MS): void {
    if (!environment.syncEnabled || !this.canSync()) return;
    this.clearSyncTimer();
    this.syncTimer = setTimeout(() => {
      this.syncTimer = undefined;
      void this.startSync(false);
    }, delayMs);
  }

  private canSync(): boolean {
    const config = this._config();
    return (
      environment.syncEnabled &&
      !this.destroyed &&
      this.auth.isAuthenticated() &&
      config.enabled &&
      config.apiKey.trim() !== ''
    );
  }

  private async runSyncLoop(): Promise<boolean> {
    let result = false;
    do {
      this.syncAgain = false;
      const full = this.pendingFullSync;
      this.pendingFullSync = false;
      result = await this.runSyncOnce(full);
    } while (this.syncAgain && this.canSync());
    return result;
  }

  private async runSyncOnce(full: boolean): Promise<boolean> {
    const config = this._config();
    const generation = this.generation;
    const controller = new AbortController();
    this.activeController = controller;
    this._status.set('syncing');
    this._error.set(null);
    let effectiveFull = full;

    const isCurrent = () => generation === this.generation && !controller.signal.aborted;

    try {
      await this.legacyMigration;
      if (!isCurrent()) return false;

      const endpoint = `${config.apiBaseUrl}/sync`;
      const requestedSince = effectiveFull ? null : this._cursor();
      let payload = await this.fetchPayload(endpoint, requestedSince, config, controller.signal);
      if (!isCurrent()) return false;

      // A lower server revision or a different server epoch means the backend
      // database was reset/replaced. Re-pull everything and push a full local
      // snapshot so neither side silently loses data.
      if (!effectiveFull) {
        const responseEpoch = payload.epoch ?? '';
        const epochChanged = responseEpoch !== '' && responseEpoch !== this.serverEpoch;
        if (payload.cursor! < (requestedSince ?? 0) || epochChanged) {
          effectiveFull = true;
          payload = await this.fetchPayload(endpoint, null, config, controller.signal);
          if (!isCurrent()) return false;
        }
      }
      const responseEpoch = payload.epoch || this.serverEpoch;
      this.serverEpoch = responseEpoch;

      // Apply a new global clear marker before merging: this wipes every local
      // record (including clock-ahead records unknown to the clearing device),
      // while legitimate post-clear records in the pull response are merged
      // back afterwards. The threshold pass then removes any stale pulled
      // record at or before the active marker.
      const serverClearedAt = payload.clearedAt ?? 0;
      const clear = await this.syncRepository.applyClearMarker(serverClearedAt);
      if (!isCurrent()) return false;

      // If this device has a pending clear/restore marker newer than the
      // server's marker, the server snapshot still contains rows from before
      // that local replacement. Ignore them and let the push below clear the
      // server first; otherwise stale pulled rows could merge back after the
      // local wipe (and clock-ahead rows would survive the threshold).
      const serverHasPendingClear = serverClearedAt >= clear.clearState.pendingClearAt;
      const merged = serverHasPendingClear ? await this.syncRepository.mergeRemote(payload) : false;
      if (!isCurrent()) return false;

      const thresholdCleared = await this.syncRepository.deleteAtOrBelow(clear.clearAt);
      if (!isCurrent()) return false;

      const changed = clear.changed || merged || thresholdCleared;
      this.persistCursor(payload.cursor ?? 0, responseEpoch);
      if (changed) await this.reloadStates();
      if (!isCurrent()) return false;

      // Routine cycles push only dirty local records; full reconciliation
      // pushes the complete snapshot.
      const local = await this.syncRepository.snapshot(!effectiveFull);
      if (!isCurrent()) return false;

      const clearState = await this.syncRepository.getClearState();
      if (!isCurrent()) return false;
      const clearAtToSend = clearState.pendingClearAt;
      const knownClearedAt = Math.max(clear.clearAt, clearState.appliedClearAt);
      const shouldPush = hasAnyRecords(local) || clearAtToSend > 0;
      if (shouldPush) {
        const pushPayload: SyncPayload = {
          ...local,
          knownClearedAt,
          ...(clearAtToSend > 0 ? { clearedAt: clearAtToSend } : {}),
        };
        const response = await this.request(
          endpoint,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${config.apiKey}`,
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(pushPayload),
          },
          controller.signal,
        );
        if (!isCurrent()) return false;

        if (await this.isStalePushResponse(response)) {
          if (!isCurrent()) return false;
          // Keep dirty flags/pending clear intact and immediately re-pull the
          // newer clear marker before retrying the push.
          this.syncAgain = true;
          return false;
        }

        await this.syncRepository.markPushed(local);
        if (clearAtToSend > 0) {
          await this.syncRepository.clearPendingClear(clearAtToSend);
        }
        if (!isCurrent()) return false;
      }

      const syncedAt = Date.now();
      this._lastSyncedAt.set(syncedAt);
      this.writeCursorState(this._cursor(), syncedAt, this.serverEpoch);
      this._status.set('idle');
      return true;
    } catch (error) {
      if (isAbortError(error) || !isCurrent()) return false;
      if (effectiveFull) this.pendingFullSync = true;
      this._error.set(error instanceof Error ? error.message : 'sync failed');
      this._status.set('error');
      return false;
    } finally {
      if (this.activeController === controller) this.activeController = null;
    }
  }

  private async isStalePushResponse(response: Response): Promise<boolean> {
    try {
      const body = (await response.json()) as { stale?: unknown } | null;
      return body !== null && typeof body === 'object' && body.stale === true;
    } catch {
      return false;
    }
  }

  private async fetchPayload(
    endpoint: string,
    since: number | null,
    config: SyncConfig,
    signal: AbortSignal,
  ): Promise<SyncPayload> {
    const url = since === null ? endpoint : `${endpoint}?since=${since}`;
    const response = await this.request(
      url,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          Accept: 'application/json',
        },
      },
      signal,
    );
    let raw: unknown;
    try {
      raw = await response.json();
    } catch (error) {
      if (isAbortError(error)) throw error;
      throw new Error('invalid sync response');
    }
    return parseSyncPayload(raw);
  }

  private async request(url: string, init: RequestInit, signal: AbortSignal): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(url, { ...init, signal, cache: 'no-store' });
    } catch (error) {
      if (isAbortError(error)) throw error;
      throw new Error('could not reach sync server');
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error('sync unauthorized: check api key');
      }
      let detail = '';
      try {
        const body = (await response.json()) as { error?: unknown } | null;
        if (body && typeof body['error'] === 'string') detail = body['error'];
      } catch {
        // Ignore non-JSON error bodies.
      }
      throw new Error(detail ? `sync failed: ${detail}` : `sync failed (http ${response.status})`);
    }
    return response;
  }

  private async reloadStates(): Promise<void> {
    await Promise.all([
      this.moodState.load(),
      this.scaleMetricsState.load(),
      this.checkInsState.load(),
      this.tagsState.load(),
      this.appSettingsState.load(),
    ]);
  }

  private loadConfig(): SyncConfig {
    const stored = this.storage.getJSON<Partial<SyncConfig> | null>(SYNC_CONFIG_KEY, null);
    return normalizeConfig(stored);
  }

  private loadCursorState(): SyncCursorState {
    const stored = this.storage.getJSON<Partial<SyncCursorState> | null>(SYNC_STATE_KEY, null);
    if (stored?.version !== SYNC_STATE_VERSION) {
      return defaultCursorState();
    }
    const cursor =
      typeof stored.cursor === 'number' && Number.isFinite(stored.cursor) && stored.cursor > 0
        ? stored.cursor
        : 0;
    const last = stored.lastSyncedAt;
    const lastSyncedAt =
      typeof last === 'number' && Number.isFinite(last) && last > 0 ? last : null;
    const epoch = typeof stored.epoch === 'string' ? stored.epoch : '';
    return { version: SYNC_STATE_VERSION, cursor, lastSyncedAt, epoch };
  }

  private writeCursorState(
    cursor: number,
    lastSyncedAt: number | null,
    epoch = this.serverEpoch,
  ): void {
    this.storage.setJSON(SYNC_STATE_KEY, {
      version: SYNC_STATE_VERSION,
      cursor,
      lastSyncedAt,
      epoch,
    } satisfies SyncCursorState);
  }

  private persistCursor(cursor: number, epoch: string): void {
    this._cursor.set(cursor);
    this.writeCursorState(cursor, this._lastSyncedAt(), epoch);
  }

  private setCursorState(cursor: number, lastSyncedAt: number | null, epoch: string): void {
    this._cursor.set(cursor);
    this._lastSyncedAt.set(lastSyncedAt);
    this.serverEpoch = epoch;
    this.writeCursorState(cursor, lastSyncedAt, epoch);
  }

  private takeLegacyPendingClear(): number {
    const value = this.storage.getJSON<unknown>(LEGACY_PENDING_CLEAR_KEY, 0);
    this.storage.remove(LEGACY_PENDING_CLEAR_KEY);
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  }

  private invalidateActiveSync(): void {
    this.generation++;
    this.activeController?.abort();
  }

  private clearSyncTimer(): void {
    if (this.syncTimer !== undefined) {
      clearTimeout(this.syncTimer);
      this.syncTimer = undefined;
    }
  }
}
