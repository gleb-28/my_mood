import { Injectable } from '@angular/core';
import { getDB } from '@core/data/idb';
import { BackupData } from './backup.models';

/** Persisted stores replaced by a backup restore (version/exportedAt are ignored). */
export type BackupRestoreData = Omit<BackupData, 'version' | 'exportedAt'>;

/**
 * Cross-store backup operations. A single IndexedDB transaction spans all
 * stores, so a failed restore or clear leaves the previous data untouched.
 */
@Injectable({ providedIn: 'root' })
export class BackupRepository {
  /** Replaces entries and every settings store present in `data` atomically. */
  async replaceAll(data: BackupRestoreData): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(
      ['moods', 'scaleMetrics', 'checkIns', 'tags', 'tagGroups', 'appSettings'],
      'readwrite',
    );

    const moodStore = tx.objectStore('moods');
    await moodStore.clear();
    for (const entry of data.entries) await moodStore.put(entry);

    if (data.scaleMetrics !== undefined) {
      const store = tx.objectStore('scaleMetrics');
      await store.clear();
      for (const metric of data.scaleMetrics) await store.put(metric);
    }

    if (data.checkIns !== undefined) {
      const store = tx.objectStore('checkIns');
      await store.clear();
      for (const checkIn of data.checkIns) await store.put(checkIn);
    }

    if (data.tagGroups !== undefined || data.tags !== undefined) {
      const groupStore = tx.objectStore('tagGroups');
      const tagStore = tx.objectStore('tags');
      await groupStore.clear();
      await tagStore.clear();
      for (const group of data.tagGroups ?? []) await groupStore.put(group);
      for (const tag of data.tags ?? []) await tagStore.put(tag);
    }

    if (data.appSettings !== undefined) {
      const store = tx.objectStore('appSettings');
      await store.clear();
      await store.put(data.appSettings);
    }

    await tx.done;
  }

  /** Clears every store in a single transaction. */
  async clearAll(): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(
      ['moods', 'scaleMetrics', 'checkIns', 'tags', 'tagGroups', 'appSettings'],
      'readwrite',
    );
    await tx.objectStore('moods').clear();
    await tx.objectStore('scaleMetrics').clear();
    await tx.objectStore('checkIns').clear();
    await tx.objectStore('tags').clear();
    await tx.objectStore('tagGroups').clear();
    await tx.objectStore('appSettings').clear();
    await tx.done;
  }
}
