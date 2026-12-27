import { Injectable, inject, signal } from '@angular/core';
import { CheckInsRepository } from './check-in.repository';
import { CheckIn, CheckInInput } from './check-in.models';
import { normalizeSyncMeta } from '@core/data/sync.models';
import { NotificationService } from '@core/services/notification.service';
import { normalizeMetricColor } from '@shared/helpers/color-tokens';

function normalizeCheckIn(checkIn: CheckIn): CheckIn {
  const color = normalizeMetricColor(checkIn.color);
  return color === checkIn.color ? checkIn : { ...checkIn, color };
}

@Injectable({ providedIn: 'root' })
export class CheckInsState {
  private repo = inject(CheckInsRepository);
  private notify = inject(NotificationService);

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
      this._checkIns.set((await this.repo.getAll()).map(normalizeCheckIn));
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

  async add(checkIn: CheckInInput) {
    try {
      const saved = await this.repo.put({
        ...checkIn,
        color: normalizeMetricColor(checkIn.color),
      });
      this._checkIns.update((current) => [...current, saved]);
      this.notify.success(`added ${saved.label}`);
    } catch (e) {
      this._error.set('Failed to add check-in.');
      this.notify.error('failed to add check-in');
    }
  }

  async update(id: string, data: Partial<CheckInInput>) {
    const existing = this.getById(id);
    if (!existing) return;
    const updated = {
      ...existing,
      ...data,
      ...(data.color === undefined ? {} : { color: normalizeMetricColor(data.color) }),
    };
    try {
      const saved = await this.repo.put(updated);
      this._checkIns.update((current) => current.map((c) => (c.id === id ? saved : c)));
      this.notify.success(`updated ${saved.label}`);
    } catch (e) {
      this._error.set('Failed to update check-in.');
      this.notify.error('failed to update check-in');
    }
  }

  async delete(id: string) {
    const removed = this.getById(id);
    try {
      await this.repo.delete(id);
      this._checkIns.update((current) => current.filter((c) => c.id !== id));
      this.notify.success(`deleted ${removed?.label ?? 'check-in'}`);
    } catch (e) {
      this._error.set('Failed to delete check-in.');
      this.notify.error('failed to delete check-in');
    }
  }

  /** Replaces every check-in with the given set (used by backup import). */
  async replaceAll(checkIns: CheckIn[]) {
    const now = Date.now();
    const normalized = checkIns.map((checkIn) => normalizeSyncMeta(normalizeCheckIn(checkIn), now));
    try {
      await this.repo.replaceAll(normalized);
      this._checkIns.set(normalized.filter((checkIn) => !checkIn.isDeleted));
    } catch (e) {
      this._error.set('Failed to import check-ins.');
      await this.load();
      throw e;
    }
  }

  /** Soft-deletes every check-in. */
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
