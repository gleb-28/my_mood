import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MoodState } from '@features/moods/data/mood.state';
import { MoodEntryForm } from '@features/moods/data/mood-entry-form';
import { MoodEntryFieldsComponent } from '@features/moods/mood-entry-fields/mood-entry-fields.component';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { MoodEntryCardComponent } from '@shared/ui/card/mood-entry-card.component';

@Component({
  selector: 'app-log',
  standalone: true,
  imports: [CommonModule, FormsModule, MoodEntryFieldsComponent, MoodEntryCardComponent],
  templateUrl: './log.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './log.component.scss',
})
export class LogComponent {
  private moodState = inject(MoodState);
  protected scaleMetricsState = inject(ScaleMetricsState);
  protected checkInsState = inject(CheckInsState);
  protected tagsState = inject(TagsState);
  protected form = new MoodEntryForm();

  protected readonly today = new Date();

  protected isSaving = signal(false);
  protected isEditing = signal(false);

  protected todayScaleMetrics = computed(() =>
    this.scaleMetricsState.resolve(this.moodState.todayEntry()?.scaleMetrics),
  );
  protected todayCheckIns = computed(() =>
    this.checkInsState.resolve(this.moodState.todayEntry()?.checkIns),
  );
  protected todayTags = computed(() => this.tagsState.resolve(this.moodState.todayEntry()?.tags));

  ngOnInit() {
    this.form.loadFromEntry(this.moodState.todayEntry());
  }

  todayEntry() {
    return this.moodState.todayEntry();
  }

  toggleEdit() {
    // Load the latest saved entry on both enter and cancel: entries may finish
    // loading or change via sync after this component initializes.
    this.form.loadFromEntry(this.moodState.todayEntry());
    this.isEditing.update((editing) => !editing);
  }

  async submitMood() {
    const payload = this.form.toPayload();
    if (!payload) return;

    this.isSaving.set(true);
    try {
      await this.moodState.saveTodayEntry(
        payload.score,
        payload.scaleMetrics,
        payload.checkIns,
        payload.tags,
        payload.note,
      );
      this.isEditing.set(false);
    } finally {
      this.isSaving.set(false);
    }
  }
}
