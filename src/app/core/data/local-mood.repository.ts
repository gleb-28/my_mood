import { Injectable } from '@angular/core';
import { MoodRepository } from './mood.repository';
import { MoodEntry } from './mood.model';
import { initDB } from './db';

@Injectable({ providedIn: 'root' })
export class LocalMoodRepository implements MoodRepository {
  // We keep the promise and await it on each call.
  // idb handles the connection pooling efficiently under the hood.
  private dbPromise = initDB();

  async getAll(): Promise<MoodEntry[]> {
    const db = await this.dbPromise;
    // Get all entries sorted by timestamp (ascending)
    const all = await db.getAllFromIndex('moods', 'by-timestamp');
    // Reverse to get newest first (descending)
    return all.reverse();
  }

  async add(entry: MoodEntry): Promise<void> {
    const db = await this.dbPromise;
    await db.put('moods', entry);
  }

  async update(entry: MoodEntry): Promise<void> {
    const db = await this.dbPromise;
    await db.put('moods', entry); // put() upserts in IndexedDB
  }

  async delete(id: string): Promise<void> {
    const db = await this.dbPromise;
    await db.delete('moods', id);
  }

  async getToday(): Promise<MoodEntry | undefined> {
    const db = await this.dbPromise;

    // Calculate start and end of today in milliseconds
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfDay = startOfDay + 86400000; // 24 hours in ms

    // Query the index for today's range
    const range = IDBKeyRange.bound(startOfDay, endOfDay);
    const todayEntries = await db.getAllFromIndex('moods', 'by-timestamp', range);

    // Return the latest entry logged today, or undefined if none
    return todayEntries.length > 0 ? todayEntries[todayEntries.length - 1] : undefined;
  }

  async addWithTimestamp(entry: MoodEntry): Promise<void> {
    const db = await this.dbPromise;
    await db.put('moods', entry);
  }
}
