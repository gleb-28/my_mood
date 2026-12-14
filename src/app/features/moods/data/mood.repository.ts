import { Injectable } from '@angular/core';
import { getStore } from '../../../core/data/idb';
import { MoodEntry } from './mood.models';

@Injectable({ providedIn: 'root' })
export class MoodRepository {
  /** All entries, newest first (by day timestamp). */
  async getAll(): Promise<MoodEntry[]> {
    const store = await getStore('moods');
    const all = await store.index('by-timestamp').getAll();
    return all.reverse();
  }

  /** Fetch a single entry by id. */
  async getById(id: string): Promise<MoodEntry | undefined> {
    const store = await getStore('moods');
    return store.get(id);
  }

  /** Insert or update an entry (put upserts). */
  async put(entry: MoodEntry): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    await store.put(entry);
  }

  /** Insert or update many entries in a single transaction. */
  async putMany(entries: MoodEntry[]): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    const tx = store.transaction;
    for (const entry of entries) {
      await store.put(entry);
    }
    await tx.done;
  }

  /** Delete an entry by id. */
  async delete(id: string): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    await store.delete(id);
  }

  /** Delete every entry. */
  async clear(): Promise<void> {
    const store = await getStore('moods', 'readwrite');
    await store.clear();
  }

  /** Fetch entries whose day timestamp is within [start, end). */
  async getBetween(start: number, end: number): Promise<MoodEntry[]> {
    const store = await getStore('moods');
    return store.index('by-timestamp').getAll(IDBKeyRange.bound(start, end, false, true));
  }
}
