import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '@core/services/auth.service';
import { LocalStorageService } from '@core/services/local-storage.service';
import { SyncClearService } from '@core/services/sync-clear.service';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { SyncRepository } from '@core/data/sync.repository';
import { SyncMeta } from '@core/data/sync.models';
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
const LOCAL_CHANGE_SYNC_DELAY_MS = 1000;

interface SyncCursorState {
  cursor: number;
  lastSyncedAt: number | null;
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

function maxUpdatedAt(payload: SyncPayload): number {
  const groups: readonly (readonly SyncMeta[])[] = [
    payload.moods,
    payload.scaleMetrics,
    payload.checkIns,
    payload.tags,
    payload.tagGroups,
    payload.appSettings,
  ];
  let max = 0;
  for (const records of groups) {
    for (const record of records) {
      if (record.updatedAt > max) max = record.updatedAt;
    }
  }
  return max;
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
 * Full reconciliation cycles (startup, sign-in, enable/config change, online,
 * manual Sync now) pull the complete server snapshot and push every local
 * record. Routine cycles triggered by local edits pull incrementally with
 * `since=<cursor>` and push only locally modified records. Full pulls prevent
 * older records from another device (for example imported history) from being
 * skipped by an already-advanced cursor, while incremental cycles avoid
 * transferring the whole dataset for every entry update.
 *
 * A global clear marker (`clearedAt`) propagates "Clear all data" across
 * devices, including records this device has never seen.
 *
 * All operations are no-ops while sync is disabled.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private storage = inject(LocalStorageService);
  private auth = inject(AuthService);
  private syncRepository = inject(SyncRepository);
  private syncClear = inject(SyncClearService);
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

  constructor() {
    if (!environment.syncEnabled) return;

    const config = this.loadConfig();
    const state = this.loadCursorState();
    this._config.set(config);
    this._cursor.set(state.cursor);
    this._lastSyncedAt.set(state.lastSyncedAt);
    this._status.set(config.enabled ? 'idle' : 'disabled');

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
        void this.syncNow();
      }
    });

    const window = this.document.defaultView;
    const handleOnline = () => {
      void this.syncNow();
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
   * base URL, aborts any in-flight request and starts a fresh sync when valid.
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
      this.setCursorState(0, null);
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

  /** Immediately runs a full pull-merge-push reconciliation (coalesced if one is active). */
  syncNow(): Promise<boolean> {
    return this.startSync(true);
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

    const isCurrent = () => generation === this.generation && !controller.signal.aborted;

    try {
      const endpoint = `${config.apiBaseUrl}/sync`;
      // Full reconciliation pulls the complete server snapshot so older records
      // from another device are never skipped by an advanced cursor. Routine
      // edit-triggered cycles only request records changed since the cursor.
      const pullUrl = full ? endpoint : `${endpoint}?since=${this._cursor()}`;
      const pullResponse = await this.request(
        pullUrl,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            Accept: 'application/json',
          },
        },
        controller.signal,
      );

      let raw: unknown;
      try {
        raw = await pullResponse.json();
      } catch (error) {
        if (isAbortError(error)) throw error;
        throw new Error('invalid sync response');
      }
      const payload = parseSyncPayload(raw);
      if (!isCurrent()) return false;

      const pulledMax = maxUpdatedAt(payload);
      const merged = await this.syncRepository.mergeRemote(payload);
      if (isCurrent() && pulledMax > this._cursor()) {
        this.persistCursor(pulledMax);
      }
      // Apply the global clear marker after merging so older records pulled
      // just now (including ones this device never had) are wiped too. A local
      // pending clear applies immediately, before the server acknowledges it.
      const clearAt = Math.max(payload.clearedAt ?? 0, this.syncClear.getPendingAt());
      const cleared = await this.syncRepository.applyClearMarker(clearAt);
      if (merged || cleared) await this.reloadStates();
      if (!isCurrent()) return false;

      // Routine cycles push only dirty local records; full reconciliation
      // pushes the complete snapshot.
      const local = await this.syncRepository.snapshot(!full);
      if (!isCurrent()) return false;

      const clearAtToSend = this.syncClear.getPendingAt();
      const pushPayload: SyncPayload =
        clearAtToSend > 0 ? { ...local, clearedAt: clearAtToSend } : local;
      if (hasAnyRecords(local) || clearAtToSend > 0) {
        await this.request(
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
      }
      if (!isCurrent()) return false;
      if (hasAnyRecords(local) || clearAtToSend > 0) {
        await this.syncRepository.markPushed(local);
        if (clearAtToSend > 0) this.syncClear.clearPending(clearAtToSend);
      }

      const syncedAt = Date.now();
      this._lastSyncedAt.set(syncedAt);
      this.storage.setJSON(SYNC_STATE_KEY, {
        cursor: this._cursor(),
        lastSyncedAt: syncedAt,
      } satisfies SyncCursorState);
      this._status.set('idle');
      return true;
    } catch (error) {
      if (isAbortError(error) || !isCurrent()) return false;
      if (full) this.pendingFullSync = true;
      this._error.set(error instanceof Error ? error.message : 'sync failed');
      this._status.set('error');
      return false;
    } finally {
      if (this.activeController === controller) this.activeController = null;
    }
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
    const cursor =
      typeof stored?.cursor === 'number' && Number.isFinite(stored.cursor) && stored.cursor > 0
        ? stored.cursor
        : 0;
    const last = stored?.lastSyncedAt;
    const lastSyncedAt =
      typeof last === 'number' && Number.isFinite(last) && last > 0 ? last : null;
    return { cursor, lastSyncedAt };
  }

  private persistCursor(cursor: number): void {
    this._cursor.set(cursor);
    this.storage.setJSON(SYNC_STATE_KEY, {
      cursor,
      lastSyncedAt: this._lastSyncedAt(),
    } satisfies SyncCursorState);
  }

  private setCursorState(cursor: number, lastSyncedAt: number | null): void {
    this._cursor.set(cursor);
    this._lastSyncedAt.set(lastSyncedAt);
    this.storage.setJSON(SYNC_STATE_KEY, {
      cursor,
      lastSyncedAt,
    } satisfies SyncCursorState);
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
