import { Injectable, inject } from '@angular/core';
import { getDB } from '@core/data/idb';
import { clearSyncStore, replaceSyncStore } from '@core/data/sync.repository';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { SyncClearService } from '@core/services/sync-clear.service';
import { BackupData } from './backup.models';

/** Persisted stores replaced by a backup restore (version/exportedAt are ignored). */
export type BackupRestoreData = Omit<BackupData, 'version' | 'exportedAt'>;

/**
 * Cross-store backup operations. A single IndexedDB transaction spans all
 * stores, so a failed restore or clear leaves the previous data untouched.
 *
 * Removed records are soft-deleted (tombstoned) instead of physically cleared,
 * so deletions can still reach other devices once sync is enabled. Existing
 * tombstones are preserved.
 */
@Injectable({ providedIn: 'root' })
export class BackupRepository {
  private syncTrigger = inject(SyncTriggerService);
  private syncClear = inject(SyncClearService);

  /** Replaces entries and every settings store in `data` atomically. */
  async replaceAll(data: BackupRestoreData): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(
      ['moods', 'scaleMetrics', 'checkIns', 'tags', 'tagGroups', 'appSettings'],
      'readwrite',
    );
    const now = Date.now();

    await replaceSyncStore(tx.objectStore('moods'), data.entries, now);
    await replaceSyncStore(tx.objectStore('scaleMetrics'), data.scaleMetrics, now);
    await replaceSyncStore(tx.objectStore('checkIns'), data.checkIns, now);
    await replaceSyncStore(tx.objectStore('tagGroups'), data.tagGroups, now);
    await replaceSyncStore(tx.objectStore('tags'), data.tags, now);
    await replaceSyncStore(tx.objectStore('appSettings'), [data.appSettings], now);

    await tx.done;
    this.syncTrigger.notify();
  }

  /** Soft-deletes every active record in all stores in a single transaction. */
  async clearAll(): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(
      ['moods', 'scaleMetrics', 'checkIns', 'tags', 'tagGroups', 'appSettings'],
      'readwrite',
    );
    const now = Date.now();

    await clearSyncStore(tx.objectStore('moods'), now);
    await clearSyncStore(tx.objectStore('scaleMetrics'), now);
    await clearSyncStore(tx.objectStore('checkIns'), now);
    await clearSyncStore(tx.objectStore('tags'), now);
    await clearSyncStore(tx.objectStore('tagGroups'), now);
    await clearSyncStore(tx.objectStore('appSettings'), now);

    await tx.done;
    this.syncClear.markPending(now);
    this.syncTrigger.notify();
  }
}
