import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodRepository } from './mood.repository';
import { MoodScore, MoodEntry } from './mood.models';
import { ScaleMetricValue } from '@features/scale-metrics/data/scale-metrics.models';
import { isSameDay, startOfDay } from '@shared/helpers/date.helpers';
import { NotificationService } from '@core/services/notification.service';

@Injectable({ providedIn: 'root' })
export class MoodState {
  private repo = inject(MoodRepository);
  private notify = inject(NotificationService);

  private _entries = signal<MoodEntry[]>([]);
  private _isLoading = signal(false);
  private _error = signal<string | null>(null);

  readonly entries = this._entries.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly todayEntry = computed(() =>
    this._entries().find((e) => isSameDay(e.timestamp, new Date())),
  );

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
    scaleMetrics: ScaleMetricValue[],
    checkIns: string[],
    tags: string[],
    note: string,
  ) {
    await this.saveEntryForDate(new Date(), score, scaleMetrics, checkIns, tags, note);
  }

  async saveEntryForDate(
    date: Date,
    score: MoodScore,
    scaleMetrics: ScaleMetricValue[],
    checkIns: string[],
    tags: string[],
    note: string,
  ) {
    const day = startOfDay(date);
    const existing = this._entries().find((e) => isSameDay(e.timestamp, date));

    if (existing) {
      // Update: preserve original timestamp (day key) and loggedAt (first save moment)
      const entry: MoodEntry = {
        ...existing,
        score,
        note: note.trim(),
        scaleMetrics: [...scaleMetrics],
        checkIns: [...checkIns],
        tags: [...tags],
      };
      this._entries.update((current) => current.map((e) => (e.id === entry.id ? entry : e)));
      try {
        await this.repo.put(entry);
        // this.notify.success('mood updated'); do not show notification
      } catch (e) {
        this._entries.update((current) => current.map((e) => (e.id === entry.id ? existing : e)));
        this._error.set('Failed to update mood.');
        this.notify.error('failed to update mood');
      }
    } else {
      const entry: MoodEntry = {
        id: crypto.randomUUID(),
        timestamp: day, // Day this mood belongs to
        loggedAt: Date.now(), // Exact moment of save
        score,
        note: note.trim(),
        scaleMetrics: [...scaleMetrics],
        checkIns: [...checkIns],
        tags: [...tags],
      };
      this._entries.update((current) => [...current, entry]);
      try {
        await this.repo.put(entry);
        // this.notify.success('mood logged'); do not show notification
      } catch (e) {
        this._entries.update((current) => current.filter((e) => e.id !== entry.id));
        this._error.set('Failed to save mood.');
        this.notify.error('failed to log mood');
      }
    }
  }

  async deleteMood(id: string) {
    this._entries.update((current) => current.filter((e) => e.id !== id));
    try {
      await this.repo.delete(id);
      this.notify.success('mood deleted');
    } catch (e) {
      this._error.set('Failed to delete mood.');
      this.notify.error('failed to delete mood');
    }
  }

  async importEntries(entries: MoodEntry[]) {
    const normalized = entries.map((e) => ({
      ...e,
      loggedAt: e.loggedAt ?? e.timestamp,
    }));
    this._entries.update((current) => [...normalized, ...current]);
    try {
      await this.repo.putMany(normalized);
    } catch (e) {
      this._entries.update((current) =>
        current.filter((entry) => !normalized.some((i) => i.id === entry.id)),
      );
      this._error.set('Failed to import entries.');
    }
  }

  /** Replaces every entry with the given set (used by backup import). */
  async replaceEntries(entries: MoodEntry[]) {
    const normalized = entries.map((e) => ({
      ...e,
      loggedAt: e.loggedAt ?? e.timestamp,
    }));
    try {
      await this.repo.clear();
      await this.repo.putMany(normalized);
      this._entries.set(normalized);
    } catch (e) {
      this._error.set('Failed to import entries.');
      await this.load();
      throw e;
    }
  }

  /**
   * Adds only the entries whose day is NOT already covered by an existing entry.
   * Existing entries are never touched (the user's own data wins).
   * Returns the entries that were actually added.
   */
  async addMissingEntries(entries: MoodEntry[]): Promise<MoodEntry[]> {
    const existingDays = new Set(this._entries().map((e) => startOfDay(new Date(e.timestamp))));
    const toAdd = entries.filter((e) => !existingDays.has(e.timestamp));
    if (toAdd.length === 0) return [];

    const normalized = toAdd.map((e) => ({ ...e, loggedAt: e.loggedAt ?? e.timestamp }));
    this._entries.update((current) => [...current, ...normalized]);
    try {
      await this.repo.putMany(normalized);
      return normalized;
    } catch (e) {
      this._entries.update((current) =>
        current.filter((entry) => !normalized.some((n) => n.id === entry.id)),
      );
      this._error.set('Failed to import entries.');
      throw e;
    }
  }

  /** Deletes every entry. */
  async clearEntries() {
    try {
      await this.repo.clear();
      this._entries.set([]);
    } catch (e) {
      this._error.set('Failed to clear entries.');
      throw e;
    }
  }
}
