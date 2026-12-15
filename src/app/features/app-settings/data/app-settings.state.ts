import { Injectable, computed, inject, signal } from '@angular/core';
import { AppSettingsRepository } from './app-settings.repository';
import { AppSettings, DEFAULT_APP_SETTINGS } from './app-settings.models';

@Injectable({ providedIn: 'root' })
export class AppSettingsState {
  private repo = inject(AppSettingsRepository);

  private _settings = signal<AppSettings>(DEFAULT_APP_SETTINGS);
  private _error = signal<string | null>(null);

  readonly settings = this._settings.asReadonly();
  readonly error = this._error.asReadonly();
  readonly weekStartDay = computed(() => this._settings().weekStartDay);

  async load(): Promise<void> {
    this._error.set(null);
    try {
      const stored = await this.repo.get();
      this._settings.set(stored ?? DEFAULT_APP_SETTINGS);
    } catch (e) {
      this._error.set('Failed to load settings.');
    }
  }

  async setWeekStartDay(day: 0 | 1) {
    const next: AppSettings = { ...this._settings(), weekStartDay: day };
    this._settings.set(next);
    try {
      await this.repo.put(next);
    } catch (e) {
      this._error.set('Failed to save settings.');
    }
  }

  /** Replaces the singleton settings document (used by backup import). */
  async replace(settings: AppSettings) {
    const next: AppSettings = { ...settings, id: 'singleton' };
    this._settings.set(next);
    try {
      await this.repo.put(next);
    } catch (e) {
      this._error.set('Failed to import settings.');
      throw e;
    }
  }

  /** Resets settings back to defaults. */
  async reset() {
    this._settings.set(DEFAULT_APP_SETTINGS);
    try {
      await this.repo.clear();
    } catch (e) {
      this._error.set('Failed to reset settings.');
    }
  }
}
