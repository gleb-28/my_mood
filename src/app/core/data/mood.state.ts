import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodRepositoryProvider } from './mood.repository';
import { CheckIn, MoodEntry, MoodScore, UserMetric } from './models';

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
      const raw = await this.repo.getAll();
      // Normalize: backfill loggedAt for old entries that don't have it
      const normalized = raw.map((e) => ({
        ...e,
        loggedAt: e.loggedAt ?? e.timestamp,
      }));
      this._entries.set(normalized);
    } catch (e) {
      this._error.set('Failed to load moods. Please try again.');
    } finally {
      this._isLoading.set(false);
    }
  }

  async saveTodayEntry(
    score: MoodScore,
    metrics: UserMetric[],
    checkIns: CheckIn[],
    tags: string[],
    note: string,
  ) {
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

    const existing = this.todayEntry();

    if (existing) {
      // Update: preserve original timestamp (day key) and loggedAt (first save moment)
      const entry: MoodEntry = {
        ...existing,
        score,
        note: note.trim(),
        metrics,
        checkIns: [...checkIns],
        tags: [...tags],
        // timestamp and loggedAt intentionally NOT updated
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
      const entry: MoodEntry = {
        id: crypto.randomUUID(),
        timestamp: startOfDay, // Day this mood belongs to
        loggedAt: Date.now(), // Exact moment of save
        score,
        note: note.trim(),
        metrics,
        tags: [...tags],
        checkIns: [...checkIns],
      };

      this._entries.update((current) => [entry, ...current]);

      try {
        await this.repo.add(entry);
      } catch (e) {
        this._entries.update((current) => current.filter((e) => e.id !== entry.id));
        this._error.set('Failed to save mood.');
      }
    }
  }

  async saveEntryForDate(
    date: Date,
    score: MoodScore,
    metrics: UserMetric[],
    checkIns: CheckIn[],
    tags: string[],
    note: string,
  ) {
    const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const endOfDay = startOfDay + 86400000;

    const existing = this._entries().find(
      (e) => e.timestamp >= startOfDay && e.timestamp < endOfDay,
    );

    if (existing) {
      // Update: preserve original timestamp and loggedAt
      const entry: MoodEntry = {
        ...existing,
        score,
        note: note.trim(),
        metrics,
        checkIns: [...checkIns],
        tags: [...tags],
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
      const entry: MoodEntry = {
        id: crypto.randomUUID(),
        timestamp: startOfDay, // Day this mood belongs to
        loggedAt: Date.now(), // Exact moment of save
        score,
        note: note.trim(),
        metrics,
        tags: [...tags],
        checkIns: [...checkIns],
      };

      this._entries.update((current) => [...current, entry]);

      try {
        await this.repo.add(entry);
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
    const normalized = entries.map((e) => ({
      ...e,
      loggedAt: e.loggedAt ?? e.timestamp,
    }));

    this._entries.update((current) => [...normalized, ...current]);

    try {
      for (const entry of normalized) {
        await this.repo.add(entry);
      }
    } catch (e) {
      this._entries.update((current) =>
        current.filter((entry) => !normalized.some((i) => i.id === entry.id)),
      );
      this._error.set('Failed to import entries.');
    }
  }
}
