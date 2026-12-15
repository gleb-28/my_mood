import { computed, inject, signal } from '@angular/core';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { ScaleMetricValue } from '@features/scale-metrics/data/scale-metrics.models';
import { MoodEntry, MoodScore } from './mood.models';

/** The value-only payload produced by a mood entry form. */
export interface MoodEntryPayload {
  score: MoodScore;
  scaleMetrics: ScaleMetricValue[];
  checkIns: string[];
  tags: string[];
  note: string;
}

/**
 * Reusable form controller for creating/editing a mood entry.
 * Owns the selection signals and the logic that converts them to/from a
 * `MoodEntry` payload, so components stay presentation-only.
 *
 * Must be created in an injection context (uses `inject`), e.g. in a
 * component field initializer.
 */
export class MoodEntryForm {
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);

  readonly scores = [1, 2, 3, 4, 5] as const;

  readonly selectedScore = signal<MoodScore | undefined>(undefined);
  readonly note = signal('');
  readonly scaleMetricValues = signal<Record<string, number>>({});
  readonly selectedCheckIns = signal<string[]>([]);
  readonly selectedTags = signal<string[]>([]);

  readonly scaleMetricDefinitions = this.scaleMetricsState.metrics;
  readonly checkIns = this.checkInsState.checkIns;
  readonly groupedTags = this.tagsState.groupedTags;

  readonly hasScore = computed(() => this.selectedScore() !== undefined);

  /** Populates the form from an existing entry (or resets when `undefined`). */
  loadFromEntry(entry: MoodEntry | undefined): void {
    if (!entry) {
      this.reset();
      return;
    }

    this.selectedScore.set(entry.score);
    this.note.set(entry.note ?? '');
    this.scaleMetricValues.set(
      Object.fromEntries(entry.scaleMetrics.map((m) => [m.scaleMetricId, m.value])),
    );
    this.selectedCheckIns.set([...entry.checkIns]);
    this.selectedTags.set([...entry.tags]);
  }

  /** Clears all selections. */
  reset(): void {
    this.selectedScore.set(undefined);
    this.note.set('');
    this.scaleMetricValues.set({});
    this.selectedCheckIns.set([]);
    this.selectedTags.set([]);
  }

  setScore(score: MoodScore): void {
    this.selectedScore.set(score);
  }

  setNote(note: string): void {
    this.note.set(note);
  }

  setScaleMetricValue(scaleMetricId: string, value: number): void {
    this.scaleMetricValues.update((current) => ({ ...current, [scaleMetricId]: value }));
  }

  toggleCheckIn(checkInId: string, selected: boolean): void {
    this.selectedCheckIns.update((current) =>
      selected ? [...current, checkInId] : current.filter((id) => id !== checkInId),
    );
  }

  toggleTag(tagId: string, selected: boolean): void {
    this.selectedTags.update((current) =>
      selected ? [...current, tagId] : current.filter((id) => id !== tagId),
    );
  }

  /** Builds the value-only payload from the current selections (or `null` if no score). */
  toPayload(): MoodEntryPayload | null {
    const score = this.selectedScore();
    if (!score) return null;

    const values = this.scaleMetricValues();
    const scaleMetrics: ScaleMetricValue[] = this.scaleMetricDefinitions().flatMap((def) => {
      const value = values[def.id];
      return value === undefined ? [] : [{ scaleMetricId: def.id, value }];
    });

    const selectedCheckInIds = this.selectedCheckIns();
    const checkIns = this.checkIns()
      .filter((c) => selectedCheckInIds.includes(c.id))
      .map((c) => c.id);

    return {
      score,
      scaleMetrics,
      checkIns,
      tags: this.selectedTags(),
      note: this.note() ?? '',
    };
  }
}
