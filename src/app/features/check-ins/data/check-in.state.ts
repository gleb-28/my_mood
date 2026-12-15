import { Injectable, inject, signal } from '@angular/core';
import { CheckInsRepository } from './check-in.repository';
import { CheckIn } from './check-in.models';

@Injectable({ providedIn: 'root' })
export class CheckInsState {
  private repo = inject(CheckInsRepository);

  private _checkIns = signal<CheckIn[]>([]);
  private _isLoading = signal(false);
  private _error = signal<string | null>(null);

  readonly checkIns = this._checkIns.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly error = this._error.asReadonly();

  async load(): Promise<void> {
    this._isLoading.set(true);
    this._error.set(null);
    try {
      this._checkIns.set(await this.repo.getAll());
    } catch (e) {
      this._error.set('Failed to load check-ins.');
    } finally {
      this._isLoading.set(false);
    }
  }

  getById(id: string): CheckIn | undefined {
    return this._checkIns().find((c) => c.id === id);
  }

  /** Resolves stored check-in ids to their definitions, dropping removed ones. */
  resolve(ids: string[] | undefined): CheckIn[] {
    if (!ids) return [];
    return ids.flatMap((id) => {
      const checkIn = this.getById(id);
      return checkIn ? [checkIn] : [];
    });
  }

  async add(checkIn: CheckIn) {
    try {
      await this.repo.put(checkIn);
      this._checkIns.update((current) => [...current, checkIn]);
    } catch (e) {
      this._error.set('Failed to add check-in.');
    }
  }

  async update(id: string, data: Partial<CheckIn>) {
    const existing = this.getById(id);
    if (!existing) return;
    const updated: CheckIn = { ...existing, ...data };
    try {
      await this.repo.put(updated);
      this._checkIns.update((current) => current.map((c) => (c.id === id ? updated : c)));
    } catch (e) {
      this._error.set('Failed to update check-in.');
    }
  }

  async delete(id: string) {
    try {
      await this.repo.delete(id);
      this._checkIns.update((current) => current.filter((c) => c.id !== id));
    } catch (e) {
      this._error.set('Failed to delete check-in.');
    }
  }

  /** Replaces every check-in with the given set (used by backup import). */
  async replaceAll(checkIns: CheckIn[]) {
    try {
      await this.repo.replaceAll(checkIns);
      this._checkIns.set(checkIns);
    } catch (e) {
      this._error.set('Failed to import check-ins.');
      await this.load();
      throw e;
    }
  }

  /** Deletes every check-in. */
  async clear() {
    try {
      await this.repo.clear();
      this._checkIns.set([]);
    } catch (e) {
      this._error.set('Failed to clear check-ins.');
      throw e;
    }
  }
}
