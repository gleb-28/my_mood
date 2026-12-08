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
  styleUrl: './log.component.scss'
})
export class LogComponent {
  private moodState = inject(MoodState);
  
  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;
  
  // Local signal for the note input
  protected note = signal('');
  
  // Current date for the header
  protected today = new Date();

  get todayEntry() {
    return this.moodState.todayEntry();
  }

  async logMood(score: 1 | 2 | 3 | 4 | 5) {
    // Pass the score and the current note (if any) to the state
    await this.moodState.logMood(score, this.note() || undefined);
    
    // Clear the note input after logging for a clean slate
    this.note.set('');
  }
}