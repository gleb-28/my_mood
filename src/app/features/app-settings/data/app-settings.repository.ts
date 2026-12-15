import { Injectable } from '@angular/core';
import { getStore } from '../../../core/data/idb';
import { AppSettings, SETTINGS_ID } from './app-settings.models';

@Injectable({ providedIn: 'root' })
export class AppSettingsRepository {
  async get(): Promise<AppSettings | undefined> {
    const store = await getStore('appSettings');
    return store.get(SETTINGS_ID);
  }

  /** Insert or update the single settings document. */
  async put(settings: AppSettings): Promise<void> {
    const store = await getStore('appSettings', 'readwrite');
    await store.put(settings);
  }

  /** Removes the settings document (falls back to defaults on load). */
  async clear(): Promise<void> {
    const store = await getStore('appSettings', 'readwrite');
    await store.clear();
  }
}
