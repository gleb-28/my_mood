import { Component, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MoodState } from '@features/moods/data/mood.state';
import { MOOD_SCALE, MoodEntry } from '@features/moods/data/mood.models';
import { MoodEntryForm } from '@features/moods/data/mood-entry-form';
import { MoodEntryFieldsComponent } from '@features/moods/mood-entry-fields/mood-entry-fields.component';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { DialogService } from '@shared/services/dialog.service';
import { ModalComponent } from '@shared/ui/modal/modal.component';

@Component({
  selector: 'app-day-entry-modal',
  imports: [CommonModule, FormsModule, MoodEntryFieldsComponent, ModalComponent],
  templateUrl: './day-entry-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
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

  protected isEditing = signal(false);
  protected isSaving = signal(false);

  ngOnInit() {
    this.form.loadFromEntry(this.existingEntry());
  }

  startEdit() {
    // Reload from the latest entry in case it changed while the modal was open.
    this.form.loadFromEntry(this.existingEntry());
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

  close() {
    this.closeModal.emit();
  }
}
