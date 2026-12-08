import { Component, inject, input, output, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MoodState } from '../../../core/data/mood.state';
import { MOOD_SCALE, MoodEntry } from '../../../core/data/mood.model';

@Component({
  selector: 'app-day-entry-modal',
  imports: [CommonModule, FormsModule],
  templateUrl: './day-entry-modal.html',
  styleUrl: './day-entry-modal.scss',
})
export class DayEntryModalComponent {
  private moodState = inject(MoodState);

  selectedDate = input.required<Date>();
  existingEntry = input<MoodEntry | undefined>();
  closeModal = output<void>();

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  protected selectedScore = signal<1 | 2 | 3 | 4 | 5 | undefined>(undefined);
  protected note = signal('');
  protected isEditing = signal(false);
  protected isSaving = signal(false);

  ngOnInit() {
    const entry = this.existingEntry();
    if (entry) {
      this.selectedScore.set(entry.score);
      this.note.set(entry.note || '');
    }
  }

  selectMood(score: 1 | 2 | 3 | 4 | 5) {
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
      await this.moodState.saveEntryForDate(this.selectedDate(), score, this.note() || undefined);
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
      await this.moodState.saveEntryForDate(this.selectedDate(), score, this.note() || undefined);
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

  close() {
    this.closeModal.emit();
  }
}
