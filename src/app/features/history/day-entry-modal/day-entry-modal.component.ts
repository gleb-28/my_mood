import { Component, inject, input, output, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MoodState } from '../../moods/data/mood.state';
import { MOOD_SCALE, MoodEntry, MoodScore } from '../../moods/data/mood.models';
import { RangePickerComponent } from '../../../shared/components/range-picker/range-picker.component';
import { ScaleMetricsState } from '../../metrics/data/scale-metrics.state';
import { ScaleMetricValue } from '../../metrics/data/scale-metrics.models';
import { TextareaAutoResizeDirective } from '../../../shared/directives/textarea-auto-resize.directive';
import { CheckInsState } from '../../check-ins/data/check-in.state';
import { TagsState } from '../../tags/data/tag.state';
import { DialogService } from '../../../shared/services/dialog.service';

@Component({
  selector: 'app-day-entry-modal',
  imports: [CommonModule, FormsModule, RangePickerComponent, TextareaAutoResizeDirective],
  templateUrl: './day-entry-modal.component.html',
  styleUrl: './day-entry-modal.component.scss',
})
export class DayEntryModalComponent {
  private moodState = inject(MoodState);
  protected scaleMetricsState = inject(ScaleMetricsState);
  protected checkInsState = inject(CheckInsState);
  protected tagsState = inject(TagsState);
  private dialogService = inject(DialogService);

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
  protected metricDefinitions = this.scaleMetricsState.metrics;
  protected activeCheckIns = this.checkInsState.checkIns;
  protected selectedCheckIns = signal<string[]>([]);
  protected groupedTags = this.tagsState.groupedTags;
  protected selectedTags = signal<string[]>([]);

  ngOnInit() {
    const entry = this.existingEntry();
    if (entry) {
      this.selectedScore.set(entry.score);
      this.note.set(entry.note || '');
      if (entry.scaleMetrics && entry.scaleMetrics.length > 0) {
        const metricsRecord = Object.fromEntries(
          entry.scaleMetrics.map((m) => [m.scaleMetricId, m.value]),
        );
        this.selectedMetricValues.set(metricsRecord);
      } else {
        this.selectedMetricValues.set({});
      }
      this.selectedCheckIns.set(entry.checkIns || []);
      this.selectedTags.set(entry.tags || []);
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

    const dateStr = new Date(entry.timestamp).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    const confirmed = await this.dialogService.confirm({
      title: 'delete mood entry?',
      message: `are you sure you want to delete the mood entry for ${dateStr}?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      this.moodState.deleteMood(entry.id);
      this.closeModal.emit();
    }
  }

  onMetricValueChange(definitionId: string, value: number) {
    this.selectedMetricValues.update((current) => ({ ...current, [definitionId]: value }));
  }

  private buildMetricInstances(): ScaleMetricValue[] {
    const values = this.selectedMetricValues();
    return this.metricDefinitions().flatMap((def) => {
      const val = values[def.id];
      if (val === undefined) return []; // Skip if user didn't touch this slider
      return [{ scaleMetricId: def.id, value: val }];
    });
  }

  onCheckInToggle(definitionId: string, isChecked: boolean) {
    this.selectedCheckIns.update((current) => {
      if (isChecked) return [...current, definitionId];
      return current.filter((id) => id !== definitionId);
    });
  }

  private buildCheckInInstances(): string[] {
    const selectedIds = this.selectedCheckIns();
    return this.activeCheckIns()
      .filter((def) => selectedIds.includes(def.id))
      .map((def) => def.id);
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
