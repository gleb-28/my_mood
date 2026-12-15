import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MOOD_SCALE } from '@features/moods/data/mood.models';
import { MoodState } from '@features/moods/data/mood.state';
import { MoodEntryForm } from '@features/moods/data/mood-entry-form';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { RangePickerComponent } from '@shared/ui/range-picker/range-picker.component';
import { MoodEntryCardComponent } from '@shared/ui/card/mood-entry-card.component';
import { TextareaAutoResizeDirective } from '@shared/directives/textarea-auto-resize.directive';

@Component({
  selector: 'app-log',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RangePickerComponent,
    MoodEntryCardComponent,
    TextareaAutoResizeDirective,
  ],
  templateUrl: './log.component.html',
  styleUrl: './log.component.scss',
})
export class LogComponent {
  private moodState = inject(MoodState);
  protected scaleMetricsState = inject(ScaleMetricsState);
  protected checkInsState = inject(CheckInsState);
  protected tagsState = inject(TagsState);
  protected form = new MoodEntryForm();

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = this.form.scores;
  protected readonly today = new Date();

  // Thin aliases so the template stays declarative.
  protected selectedScore = this.form.selectedScore;
  protected note = this.form.note;
  protected selectedScaleMetricValues = this.form.scaleMetricValues;
  protected activeScaleMetricDefinitions = this.form.scaleMetricDefinitions;
  protected activeCheckIns = this.form.checkIns;
  protected selectedCheckIns = this.form.selectedCheckIns;
  protected groupedTags = this.form.groupedTags;
  protected selectedTags = this.form.selectedTags;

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

  selectMood(score: Parameters<MoodEntryForm['setScore']>[0]) {
    this.form.setScore(score);
  }

  toggleEdit() {
    if (this.isEditing()) {
      // Cancel edit — restore the saved entry.
      this.form.loadFromEntry(this.moodState.todayEntry());
    }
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

  onScaleMetricValueChange(id: string, value: number) {
    this.form.setScaleMetricValue(id, value);
  }

  onCheckInToggle(id: string, checked: boolean) {
    this.form.toggleCheckIn(id, checked);
  }

  onTagToggle(id: string, checked: boolean) {
    this.form.toggleTag(id, checked);
  }
}
