import { Injectable, inject } from '@angular/core';
import { getStore } from '@core/data/idb';
import { stampActive, stampDeleted } from '@core/data/sync.models';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { clearSyncStore, replaceSyncStore } from '@core/data/sync.repository';
import { CheckIn, CheckInInput } from './check-in.models';

@Injectable({ providedIn: 'root' })
export class CheckInsRepository {
  private syncTrigger = inject(SyncTriggerService);
  /** All active check-ins. */
  async getAll(): Promise<CheckIn[]> {
    const store = await getStore('checkIns');
    const all = await store.getAll();
    return all.filter((checkIn) => !checkIn.isDeleted);
  }

  /** Every record including soft-delete tombstones (for sync). */
  async getAllIncludingDeleted(): Promise<CheckIn[]> {
    const store = await getStore('checkIns');
    return store.getAll();
  }

  /** Insert or update a check-in, stamping fresh active sync metadata. */
  async put(checkIn: CheckInInput | CheckIn): Promise<CheckIn> {
    const store = await getStore('checkIns', 'readwrite');
    const saved: CheckIn = stampActive(checkIn);
    await store.put(saved);
    this.syncTrigger.notify();
    return saved;
  }

  /** Writes a record with its existing metadata preserved (sync/restore). */
  async putRaw(checkIn: CheckIn): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    await store.put(checkIn);
    this.syncTrigger.notify();
  }

  /** Soft-delete a check-in by id. */
  async delete(id: string): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    const existing = await store.get(id);
    if (!existing || existing.isDeleted) return;
    await store.put(stampDeleted(existing));
    this.syncTrigger.notify();
  }

  /** Replaces all check-ins (preserving metadata); removed active ones become tombstones. */
  async replaceAll(checkIns: CheckIn[]): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    await replaceSyncStore(store, checkIns);
    this.syncTrigger.notify();
  }

  /** Soft-deletes every active check-in. */
  async clear(): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    await clearSyncStore(store);
    this.syncTrigger.notify();
  }
}
