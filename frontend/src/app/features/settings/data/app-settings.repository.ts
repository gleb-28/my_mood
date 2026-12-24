import { Injectable, inject } from '@angular/core';
import { getStore } from '@core/data/idb';
import { stampActive, stampDeleted } from '@core/data/sync.models';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { AppSettings, AppSettingsInput, SETTINGS_ID } from './app-settings.models';

@Injectable({ providedIn: 'root' })
export class AppSettingsRepository {
  private syncTrigger = inject(SyncTriggerService);
  /** The active singleton settings document, if one has been saved. */
  async get(): Promise<AppSettings | undefined> {
    const store = await getStore('appSettings');
    const settings = await store.get(SETTINGS_ID);
    return settings && !settings.isDeleted ? settings : undefined;
  }

  /** The singleton including a soft-delete tombstone (for sync). */
  async getIncludingDeleted(): Promise<AppSettings | undefined> {
    const store = await getStore('appSettings');
    return store.get(SETTINGS_ID);
  }

  /** Insert or update the single settings document, stamping active metadata. */
  async put(settings: AppSettingsInput | AppSettings): Promise<AppSettings> {
    const store = await getStore('appSettings', 'readwrite');
    const saved: AppSettings = stampActive(settings);
    await store.put(saved);
    this.syncTrigger.notify();
    return saved;
  }

  /** Writes the singleton with its existing metadata preserved (sync/restore). */
  async putRaw(settings: AppSettings): Promise<void> {
    const store = await getStore('appSettings', 'readwrite');
    await store.put(settings);
    this.syncTrigger.notify();
  }

  /** Soft-deletes the settings document (falls back to defaults on load). */
  async clear(): Promise<void> {
    const store = await getStore('appSettings', 'readwrite');
    const existing = await store.get(SETTINGS_ID);
    if (!existing || existing.isDeleted) return;
    await store.put(stampDeleted(existing));
    this.syncTrigger.notify();
  }
}
