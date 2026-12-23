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
  /** Replaces entries and every settings store in `data` atomically. */
  async replaceAll(data: BackupRestoreData): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(
      ['moods', 'scaleMetrics', 'checkIns', 'tags', 'tagGroups', 'appSettings'],
      'readwrite',
    );

    const moodStore = tx.objectStore('moods');
    await moodStore.clear();
    for (const entry of data.entries) await moodStore.put(entry);

    const scaleMetricsStore = tx.objectStore('scaleMetrics');
    await scaleMetricsStore.clear();
    for (const metric of data.scaleMetrics) await scaleMetricsStore.put(metric);

    const checkInsStore = tx.objectStore('checkIns');
    await checkInsStore.clear();
    for (const checkIn of data.checkIns) await checkInsStore.put(checkIn);

    const groupStore = tx.objectStore('tagGroups');
    const tagStore = tx.objectStore('tags');
    await groupStore.clear();
    await tagStore.clear();
    for (const group of data.tagGroups) await groupStore.put(group);
    for (const tag of data.tags) await tagStore.put(tag);

    const appSettingsStore = tx.objectStore('appSettings');
    await appSettingsStore.clear();
    await appSettingsStore.put(data.appSettings);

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
