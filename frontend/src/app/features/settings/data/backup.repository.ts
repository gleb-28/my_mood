import { Injectable, inject } from '@angular/core';
import { getDB } from '@core/data/idb';
import { markLocalClear, readClearState } from '@core/data/sync.repository';
import { SyncMeta, nextSyncTimestamp } from '@core/data/sync.models';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { BackupData } from './backup.models';

/** Persisted stores replaced by a backup restore (version/exportedAt are ignored). */
export type BackupRestoreData = Omit<BackupData, 'version' | 'exportedAt'>;

const DATA_STORES = [
  'moods',
  'scaleMetrics',
  'checkIns',
  'tags',
  'tagGroups',
  'appSettings',
] as const;

type DataStores = (typeof DATA_STORES)[number];

interface DataStore {
  clear(): Promise<unknown>;
}

async function clearDataStores(tx: { objectStore(name: DataStores): unknown }): Promise<void> {
  for (const name of DATA_STORES) {
    await (tx.objectStore(name) as DataStore).clear();
  }
}

interface PutStore<T> {
  put(value: T): Promise<unknown>;
}

async function putAll<T>(store: PutStore<T>, records: readonly T[]): Promise<void> {
  for (const record of records) await store.put(record);
}

/** Stamps a restored record as a fresh active local write. */
function stampRestored<T extends { id: string }>(record: T, updatedAt: number): T & SyncMeta {
  return { ...record, updatedAt, isDeleted: false, dirty: true };
}

/**
 * Cross-store backup operations. A single IndexedDB transaction spans all
 * data stores and the device-local syncState store, so a failed restore or
 * clear leaves the previous data untouched.
 *
 * Clear-all and restore are global dataset replacements: they physically empty
 * all data stores and advance the global clear marker, so pre-existing local
 * and server rows (including records this device never saw) cannot survive.
 */
@Injectable({ providedIn: 'root' })
export class BackupRepository {
  private syncTrigger = inject(SyncTriggerService);

  /**
   * Replaces every store with the backup contents. Old local rows/tombstones
   * are physically removed, the global clear marker advances beyond any known
   * marker, and restored records are stamped strictly after that marker so a
   * restore survives server clears and other devices adopt it as a replacement.
   */
  async replaceAll(data: BackupRestoreData): Promise<void> {
    const db = await getDB();
    const tx = db.transaction([...DATA_STORES, 'syncState'], 'readwrite');
    const stateStore = tx.objectStore('syncState');
    const state = await readClearState(stateStore);

    const base = Math.max(Date.now(), state.appliedClearAt + 1, state.pendingClearAt + 1);
    const clearAt = nextSyncTimestamp(base);
    const recordAt = nextSyncTimestamp(clearAt + 1);

    await clearDataStores(tx);
    await putAll(
      tx.objectStore('moods'),
      data.entries.map((record) => stampRestored(record, recordAt)),
    );
    await putAll(
      tx.objectStore('scaleMetrics'),
      data.scaleMetrics.map((record) => stampRestored(record, recordAt)),
    );
    await putAll(
      tx.objectStore('checkIns'),
      data.checkIns.map((record) => stampRestored(record, recordAt)),
    );
    await putAll(
      tx.objectStore('tags'),
      data.tags.map((record) => stampRestored(record, recordAt)),
    );
    await putAll(
      tx.objectStore('tagGroups'),
      data.tagGroups.map((record) => stampRestored(record, recordAt)),
    );
    await tx.objectStore('appSettings').put(stampRestored(data.appSettings, recordAt));
    await markLocalClear(stateStore, clearAt);

    await tx.done;
    this.syncTrigger.notify();
  }

  /**
   * Physically deletes every record and advances the global clear marker in
   * the same IndexedDB transaction. The marker is always strictly newer than
   * any marker already known locally, even if this device's clock is behind.
   */
  async clearAll(): Promise<void> {
    const db = await getDB();
    const tx = db.transaction([...DATA_STORES, 'syncState'], 'readwrite');
    const stateStore = tx.objectStore('syncState');
    const state = await readClearState(stateStore);

    const base = Math.max(Date.now(), state.appliedClearAt + 1, state.pendingClearAt + 1);
    const clearAt = nextSyncTimestamp(base);

    await clearDataStores(tx);
    await markLocalClear(stateStore, clearAt);

    await tx.done;
    this.syncTrigger.notify();
  }
}
