import { Injectable, signal, computed } from '@angular/core';
import { APP_SETTINGS_STORAGE_KEY, AppSettings } from './models';

@Injectable({ providedIn: 'root' })
export class AppSettingsState {
  private _settings = signal<AppSettings>(this.load());
  readonly settings = this._settings.asReadonly();
  readonly weekStartDay = computed(() => this._settings().weekStartDay);

  private load(): AppSettings {
    try {
      const stored = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : { weekStartDay: 1 }; // Default to Monday
    } catch {
      return { weekStartDay: 1 };
    }
  }

  private save() {
    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(this._settings()));
  }

  setWeekStartDay(day: 0 | 1) {
    this._settings.update((s) => ({ ...s, weekStartDay: day }));
    this.save();
  }
}
