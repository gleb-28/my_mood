import { Component, inject, input, output, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MoodState } from '../../../core/data/mood.state';
import { CheckIn, MOOD_SCALE, MoodEntry, MoodScore, UserMetric } from '../../../core/data/models';
import { RangePickerComponent } from '../../../shared/components/range-picker/range-picker.component';
import { MetricConfigState } from '../../../core/data/metric-config.state';
import { TextareaAutoResizeDirective } from '../../../shared/directives/textarea-auto-resize.directive';
import { CheckInState } from '../../../core/data/check-in.state';
import { TagsState } from '../../../core/data/tags.state';

@Component({
  selector: 'app-day-entry-modal',
  imports: [CommonModule, FormsModule, RangePickerComponent, TextareaAutoResizeDirective],
  templateUrl: './day-entry-modal.component.html',
  styleUrl: './day-entry-modal.component.scss',
})
export class DayEntryModalComponent {
  private moodState = inject(MoodState);
  protected metricConfigState = inject(MetricConfigState);
  protected checkInState = inject(CheckInState);
  protected tagsState = inject(TagsState);

  selectedDate = input.required<Date>();
  existingEntry = input<MoodEntry | undefined>();
  closeModal = output<void>();

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  protected selectedScore = signal<MoodScore | undefined>(undefined);
  protected note = signal('');
  protected isEditing = signal(false);
  protected isSaving = signal(false);
  protected selectedMetricValues = signal<Record<string, number>>({});
  protected metricDefinitions = this.metricConfigState.definitions;
  protected activeCheckIns = this.checkInState.definitions;
  protected selectedCheckIns = signal<string[]>([]);
  protected groupedTags = this.tagsState.groupedTags;
  protected selectedTags = signal<string[]>([]);

  ngOnInit() {
    const entry = this.existingEntry();
    if (entry) {
      this.selectedScore.set(entry.score);
      this.note.set(entry.note || '');
      if (entry.metrics && entry.metrics.length > 0) {
        const metricsRecord = Object.fromEntries(
          entry.metrics.map((m) => [m.definitionId, m.value]),
        );
        this.selectedMetricValues.set(metricsRecord);
        this.selectedCheckIns.set(entry.checkIns?.map((c) => c.definitionId) || []);
        this.selectedTags.set(entry.tags || []);
      } else {
        this.selectedMetricValues.set({});
        this.selectedCheckIns.set([]);
        this.selectedTags.set([]);
      }
    }
  }

  selectMood(score: MoodScore) {
    this.selectedScore.set(score);
  }

  startEdit() {
    this.isEditing.set(true);
  }

  cancelEdit() {
    const entry = this.existingEntry();
    if (entry) {
      this.selectedScore.set(entry.score);
      this.note.set(entry.note || '');
    }
    this.isEditing.set(false);
  }

  async createEntry() {
    const score = this.selectedScore();
    if (!score) return;

    this.isSaving.set(true);
    try {
      await this.moodState.saveEntryForDate(
        this.selectedDate(),
        score,
        this.buildMetricInstances(),
        this.buildCheckInInstances(),
        this.selectedTags(),
        this.note() || '',
      );
      this.closeModal.emit();
    } finally {
      this.isSaving.set(false);
    }
  }

  async updateEntry() {
    const score = this.selectedScore();
    if (!score) return;

    this.isSaving.set(true);
    try {
      await this.moodState.saveEntryForDate(
        this.selectedDate(),
        score,
        this.buildMetricInstances(),
        this.buildCheckInInstances(),
        this.selectedTags(),
        this.note() || '',
      );
      this.closeModal.emit();
    } finally {
      this.isSaving.set(false);
    }
  }

  async deleteEntry() {
    const entry = this.existingEntry();
    if (!entry) return;

    if (confirm('Delete this mood entry?')) {
      await this.moodState.deleteMood(entry.id);
      this.closeModal.emit();
    }
  }

  onMetricValueChange(definitionId: string, value: number) {
    this.selectedMetricValues.update((current) => ({ ...current, [definitionId]: value }));
  }

  private buildMetricInstances(): UserMetric[] {
    const values = this.selectedMetricValues();
    return this.metricDefinitions().flatMap((def) => {
      const val = values[def.id];
      if (val === undefined) return []; // Skip if user didn't touch this slider

      return [
        {
          definitionId: def.id,
          label: def.label,
          value: val,
          min: def.min,
          max: def.max,
          icon: def.icon,
          color: def.color,
          isEmoji: def.isEmoji,
        },
      ];
    });
  }

  onCheckInToggle(definitionId: string, isChecked: boolean) {
    this.selectedCheckIns.update((current) => {
      if (isChecked) return [...current, definitionId];
      return current.filter((id) => id !== definitionId);
    });
  }

  private buildCheckInInstances(): CheckIn[] {
    const selectedIds = this.selectedCheckIns();
    return this.activeCheckIns()
      .filter((def) => selectedIds.includes(def.id))
      .map((def) => ({
        definitionId: def.id,
        label: def.label,
        icon: def.icon,
        isEmoji: def.isEmoji,
        color: def.color,
      }));
  }

  onTagToggle(tagId: string, isChecked: boolean) {
    this.selectedTags.update((current) => {
      if (isChecked) return [...current, tagId];
      return current.filter((id) => id !== tagId);
    });
  }

  close() {
    this.closeModal.emit();
  }
}
