import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodRepository } from './mood.repository';
import {
  MoodScore,
  MoodEntry,
  MoodEntryInput,
  formatDayKey,
  moodDayKey,
  normalizeMoodEntry,
} from './mood.models';
import { ScaleMetricValue } from '@features/scale-metrics/data/scale-metrics.models';
import { normalizeSyncMeta } from '@core/data/sync.models';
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
      // Normalize: backfill loggedAt and the canonical day for legacy entries
      const normalized = raw.map((e) =>
        normalizeMoodEntry({
          ...e,
          loggedAt: e.loggedAt ?? e.timestamp,
        }),
      );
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

    try {
      const entry = normalizeMoodEntry(
        existing
          ? {
              // Update: preserve original day key, loggedAt and imported flag.
              ...existing,
              day: existing.day ?? formatDayKey(existing.timestamp),
              score,
              note: note.trim(),
              scaleMetrics: [...scaleMetrics],
              checkIns: [...checkIns],
              tags: [...tags],
            }
          : {
              id: crypto.randomUUID(),
              day: formatDayKey(day),
              timestamp: day, // Local start of the day this mood belongs to
              loggedAt: Date.now(), // Exact moment of save
              score,
              note: note.trim(),
              scaleMetrics: [...scaleMetrics],
              checkIns: [...checkIns],
              tags: [...tags],
            },
      );

      const saved = await this.repo.put(entry);
      if (existing) {
        this._entries.update((current) => current.map((e) => (e.id === saved.id ? saved : e)));
      } else {
        this._entries.update((current) => [...current, saved]);
      }
    } catch (e) {
      if (existing) {
        this._error.set('Failed to update mood.');
        this.notify.error('failed to update mood');
      } else {
        this._error.set('Failed to save mood.');
        this.notify.error('failed to log mood');
      }
    }
  }

  async deleteMood(id: string) {
    try {
      await this.repo.delete(id);
      this._entries.update((current) => current.filter((e) => e.id !== id));
      this.notify.success('mood deleted');
    } catch (e) {
      this._error.set('Failed to delete mood.');
      this.notify.error('failed to delete mood');
    }
  }

  async importEntries(entries: MoodEntry[]) {
    const normalized = entries.map((e) =>
      normalizeMoodEntry({
        ...e,
        loggedAt: e.loggedAt ?? e.timestamp,
      }),
    );
    try {
      const saved = await this.repo.putMany(normalized);
      this._entries.update((current) => [...saved, ...current]);
    } catch (e) {
      this._error.set('Failed to import entries.');
    }
  }

  /** Replaces every entry with the given set (used by backup import). */
  async replaceEntries(entries: MoodEntry[]) {
    const now = Date.now();
    const normalized = entries.map((entry) => {
      const record = normalizeMoodEntry({
        ...entry,
        loggedAt: entry.loggedAt ?? entry.timestamp,
      });
      return normalizeSyncMeta(record, now, record.loggedAt);
    });
    try {
      await this.repo.replaceAll(normalized);
      this._entries.set(normalized.filter((entry) => !entry.isDeleted));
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
  async addMissingEntries(entries: MoodEntryInput[]): Promise<MoodEntry[]> {
    const existingDays = new Set(this._entries().map((e) => moodDayKey(e)));
    const toAdd = entries.filter((e) => !existingDays.has(moodDayKey(e)));
    if (toAdd.length === 0) return [];

    const normalized = toAdd.map((e): MoodEntryInput =>
      normalizeMoodEntry({
        ...e,
        loggedAt: e.loggedAt ?? e.timestamp,
      }),
    );
    try {
      const saved = await this.repo.putMany(normalized);
      this._entries.update((current) => [...saved, ...current]);
      return saved;
    } catch (e) {
      this._error.set('Failed to import entries.');
      throw e;
    }
  }

  /** Soft-deletes every entry. */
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
