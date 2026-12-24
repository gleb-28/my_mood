import { Injectable } from '@angular/core';
import { getStore } from '@core/data/idb';
import { stampActive, stampDeleted } from '@core/data/sync.models';
import { clearSyncStore, replaceSyncStore } from '@core/data/sync.repository';
import { MoodEntry, MoodEntryInput } from './mood.models';

@Injectable({ providedIn: 'root' })
export class MoodRepository {
  /** All active entries, newest first (by day timestamp). */
  async getAll(): Promise<MoodEntry[]> {
    const store = await getStore('moods');
    const all = await store.index('by-timestamp').getAll();
    return all.filter((entry) => !entry.isDeleted).reverse();
  }

  /** Every record including soft-delete tombstones (for sync). */
  async getAllIncludingDeleted(): Promise<MoodEntry[]> {
    const store = await getStore('moods');
    return store.getAll();
  }

  /** Fetch a single active entry by id. */
  async getById(id: string): Promise<MoodEntry | undefined> {
    const store = await getStore('moods');
    const entry = await store.get(id);
    return entry && !entry.isDeleted ? entry : undefined;
  }

  /** Insert or update an entry, stamping fresh active sync metadata. */
  async put(entry: MoodEntryInput | MoodEntry): Promise<MoodEntry> {
    const store = await getStore('moods', 'readwrite');
    const saved: MoodEntry = stampActive(entry);
    await store.put(saved);
    return saved;
  }

  /** Insert or update many entries in a single transaction. */
  async putMany(entries: (MoodEntryInput | MoodEntry)[]): Promise<MoodEntry[]> {
    const now = Date.now();
    const saved: MoodEntry[] = entries.map((entry) => stampActive(entry, now));
    const store = await getStore('moods', 'readwrite');
    const tx = store.transaction;
    for (const entry of saved) {
      await store.put(entry);
    }
    await tx.done;
    return saved;
  }

  /** Writes a record with its existing metadata preserved (sync/restore). */
  async putRaw(entry: MoodEntry): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    await store.put(entry);
  }

  /** Soft-delete an entry by id. */
  async delete(id: string): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    const existing = await store.get(id);
    if (!existing || existing.isDeleted) return;
    await store.put(stampDeleted(existing));
  }

  /** Soft-delete every active entry. */
  async clear(): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    await clearSyncStore(store);
  }

  /** Replaces all entries (preserving metadata); removed active entries become tombstones. */
  async replaceAll(entries: MoodEntry[]): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    await replaceSyncStore(store, entries);
  }

  /** Fetch active entries whose day timestamp is within [start, end). */
  async getBetween(start: number, end: number): Promise<MoodEntry[]> {
    const store = await getStore('moods');
    const entries = await store
      .index('by-timestamp')
      .getAll(IDBKeyRange.bound(start, end, false, true));
    return entries.filter((entry) => !entry.isDeleted);
  }
}
