import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodRepositoryProvider } from './mood.repository';
import { MoodEntry } from './mood.model';

@Injectable({ providedIn: 'root' })
export class MoodState {
  private repo = inject(MoodRepositoryProvider);

  private _entries = signal<MoodEntry[]>([]);
  private _isLoading = signal(false);
  private _error = signal<string | null>(null);

  readonly entries = this._entries.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly todayEntry = computed(() => {
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return this._entries().find((e) => e.timestamp >= startOfDay);
  });

  async load() {
    this._isLoading.set(true);
    this._error.set(null);
    try {
      const data = await this.repo.getAll();
      this._entries.set(data);
    } catch (e) {
      this._error.set('Failed to load moods. Please try again.');
    } finally {
      this._isLoading.set(false);
    }
  }

  // Replaces logMood - handles both create and update for today's entry
  async saveTodayEntry(score: 1 | 2 | 3 | 4 | 5, note?: string) {
    const existing = this.todayEntry();

    let entry: MoodEntry;

    if (existing) {
      // Update existing today's entry (keep same ID, update timestamp)
      entry = {
        ...existing,
        score,
        note: note?.trim(),
        timestamp: Date.now(), // Update timestamp to reflect the change
      };

      // Optimistic update
      this._entries.update((current) => current.map((e) => (e.id === entry.id ? entry : e)));

      try {
        await this.repo.update(entry);
      } catch (e) {
        // Revert on failure
        this._entries.update((current) => current.map((e) => (e.id === entry.id ? existing : e)));
        this._error.set('Failed to update mood.');
      }
    } else {
      // Create new entry
      entry = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        score,
        note,
      };

      // Optimistic update
      this._entries.update((current) => [entry, ...current]);

      try {
        await this.repo.add(entry);
      } catch (e) {
        this._entries.update((current) => current.filter((e) => e.id !== entry.id));
        this._error.set('Failed to save mood.');
      }
    }
  }

  // Save entry for a specific date (not just today)
  async saveEntryForDate(date: Date, score: 1 | 2 | 3 | 4 | 5, note?: string) {
    const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const endOfDay = startOfDay + 86400000;

    // Check if entry already exists for this date
    const existing = this._entries().find(
      (e) => e.timestamp >= startOfDay && e.timestamp < endOfDay,
    );

    let entry: MoodEntry;

    if (existing) {
      // Update existing entry
      entry = {
        ...existing,
        score,
        note,
        timestamp: existing.timestamp, // Keep original timestamp
      };

      this._entries.update((current) => current.map((e) => (e.id === entry.id ? entry : e)));

      try {
        await this.repo.update(entry);
      } catch (e) {
        this._entries.update((current) => current.map((e) => (e.id === entry.id ? existing : e)));
        this._error.set('Failed to update mood.');
      }
    } else {
      // Create new entry
      entry = {
        id: crypto.randomUUID(),
        timestamp: startOfDay + 12 * 3600000, // Noon on that day
        score,
        note,
      };

      // Insert in correct sorted position (by timestamp descending)
      this._entries.update((current) => {
        const newEntries = [...current, entry];
        // Sort by timestamp descending (newest first)
        return newEntries.sort((a, b) => b.timestamp - a.timestamp);
      });

      try {
        await this.repo.addWithTimestamp(entry);
      } catch (e) {
        this._entries.update((current) => current.filter((e) => e.id !== entry.id));
        this._error.set('Failed to save mood.');
      }
    }
  }

  async deleteMood(id: string) {
    this._entries.update((current) => current.filter((e) => e.id !== id));

    try {
      await this.repo.delete(id);
    } catch (e) {
      this._error.set('Failed to delete mood.');
    }
  }

  async importEntries(entries: MoodEntry[]) {
    // Optimistic update - add all entries to local state
    this._entries.update((current) => [...entries, ...current]);

    try {
      // Add each entry to the database
      for (const entry of entries) {
        await this.repo.add(entry);
      }
    } catch (e) {
      // Revert on failure
      this._entries.update((current) =>
        current.filter((entry) => !entries.some((imported) => imported.id === entry.id)),
      );
      this._error.set('Failed to import entries.');
    }
  }
}
