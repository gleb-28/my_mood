import { Component, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MoodState } from '@features/moods/data/mood.state';
import { MOOD_SCALE, MoodEntry } from '@features/moods/data/mood.models';
import { MoodEntryForm } from '@features/moods/data/mood-entry-form';
import { RangePickerComponent } from '@shared/ui/range-picker/range-picker.component';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { TextareaAutoResizeDirective } from '@shared/directives/textarea-auto-resize.directive';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { DialogService } from '@shared/services/dialog.service';
import { ModalComponent } from '@shared/ui/modal/modal.component';

@Component({
  selector: 'app-day-entry-modal',
  imports: [CommonModule, FormsModule, RangePickerComponent, TextareaAutoResizeDirective, ModalComponent],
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

  /** The component itself is only mounted while open, so the modal is always shown. */
  protected readonly isOpen = () => true;

  protected form = new MoodEntryForm();

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = this.form.scores;

  // Thin aliases for the template.
  protected selectedScore = this.form.selectedScore;
  protected note = this.form.note;
  protected selectedScaleMetricValues = this.form.scaleMetricValues;
  protected scaleMetricDefinitions = this.form.scaleMetricDefinitions;
  protected activeCheckIns = this.form.checkIns;
  protected selectedCheckIns = this.form.selectedCheckIns;
  protected groupedTags = this.form.groupedTags;
  protected selectedTags = this.form.selectedTags;

  protected isEditing = signal(false);
  protected isSaving = signal(false);

  ngOnInit() {
    this.form.loadFromEntry(this.existingEntry());
  }

  selectMood(score: Parameters<MoodEntryForm['setScore']>[0]) {
    this.form.setScore(score);
  }

  startEdit() {
    this.isEditing.set(true);
  }

  cancelEdit() {
    this.form.loadFromEntry(this.existingEntry());
    this.isEditing.set(false);
  }

  async saveEntry() {
    const payload = this.form.toPayload();
    if (!payload) return;

    this.isSaving.set(true);
    try {
      await this.moodState.saveEntryForDate(
        this.selectedDate(),
        payload.score,
        payload.scaleMetrics,
        payload.checkIns,
        payload.tags,
        payload.note,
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
      await this.moodState.deleteMood(entry.id);
      this.closeModal.emit();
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

  close() {
    this.closeModal.emit();
  }
}
