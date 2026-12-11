import { Injectable, signal, computed } from '@angular/core';
import { CHECK_IN_STORAGE_KEY, CheckIn, CheckInDefinition } from './mood.model';

@Injectable({ providedIn: 'root' })
export class CheckInState {
  private _definitions = signal<CheckInDefinition[]>(this.loadFromStorage());
  readonly definitions = this._definitions.asReadonly();

  public getActiveCheckIns(checkIns: CheckIn[] | undefined): CheckIn[] {
    if (!checkIns) return [];

    // Get the IDs of all currently active check-ins
    const activeIds = this.definitions().map((d) => d.id);

    // Return only the check-ins that still exist in settings
    return checkIns.filter((c) => activeIds.includes(c.definitionId));
  }

  private loadFromStorage(): CheckInDefinition[] {
    try {
      const stored = localStorage.getItem(CHECK_IN_STORAGE_KEY);
      return stored ? JSON.parse(stored) : []; // Empty by default
    } catch {
      return [];
    }
  }

  private saveToStorage() {
    localStorage.setItem(CHECK_IN_STORAGE_KEY, JSON.stringify(this._definitions()));
  }

  addCustom(def: CheckInDefinition) {
    this._definitions.update((current) => [...current, def]);
    this.saveToStorage();
  }

  updateCustom(id: string, data: Partial<CheckInDefinition>) {
    this._definitions.update((current) =>
      current.map((d) => (d.id === id ? { ...d, ...data } : d)),
    );
    this.saveToStorage();
  }

  deleteCustom(id: string) {
    this._definitions.update((current) => current.filter((d) => d.id !== id));
    this.saveToStorage();
  }
}
