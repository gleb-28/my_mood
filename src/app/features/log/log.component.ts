import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MOOD_SCALE } from '../../core/data/mood.model';
import { MoodState } from '../../core/data/mood.state';

@Component({
  selector: 'app-log',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './log.component.html',
  styleUrl: './log.component.scss',
})
export class LogComponent {
  private moodState = inject(MoodState);

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  protected selectedScore = signal<1 | 2 | 3 | 4 | 5 | undefined>(undefined);
  protected note = signal('');
  protected isSaving = signal(false);
  protected isEditing = signal(false);
  protected today = new Date();

  ngOnInit() {
    this.initializeForm();
  }

  private initializeForm() {
    const entry = this.moodState.todayEntry();
    if (entry) {
      this.selectedScore.set(entry.score);
      this.note.set(entry.note || '');
    }
  }

  todayEntry() {
    return this.moodState.todayEntry();
  }

  selectMood(score: 1 | 2 | 3 | 4 | 5) {
    this.selectedScore.set(score);
  }

  toggleEdit() {
    if (this.isEditing()) {
      // Cancel edit - reset form to current values
      const entry = this.moodState.todayEntry();
      if (entry) {
        this.selectedScore.set(entry.score);
        this.note.set(entry.note || '');
      }
      this.isEditing.set(false);
    } else {
      // Start edit - form is already initialized
      this.isEditing.set(true);
    }
  }

  async submitMood() {
    const score = this.selectedScore();
    if (!score) return;

    this.isSaving.set(true);

    try {
      await this.moodState.saveTodayEntry(score, this.note() || undefined);
      // Exit edit mode after successful save
      this.isEditing.set(false);
    } finally {
      this.isSaving.set(false);
    }
  }

  formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
