import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MOOD_SCALE, MoodScore } from '@features/moods/data/mood.models';
import { MoodEntryForm } from '@features/moods/data/mood-entry-form';
import { RangePickerComponent } from '@shared/ui/range-picker/range-picker.component';
import { TextareaAutoResizeDirective } from '@shared/directives/textarea-auto-resize.directive';

/**
 * Shared mood entry fields (mood score, scale metrics, check-ins, tags and note).
 * Renders and mutates the supplied `MoodEntryForm`; parents own submit/cancel actions.
 */
@Component({
  selector: 'app-mood-entry-fields',
  standalone: true,
  imports: [FormsModule, RangePickerComponent, TextareaAutoResizeDirective],
  templateUrl: './mood-entry-fields.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './mood-entry-fields.component.scss',
})
export class MoodEntryFieldsComponent {
  readonly form = input.required<MoodEntryForm>();

  protected readonly MOOD_SCALE = MOOD_SCALE;

  protected selectMood(score: MoodScore): void {
    this.form().setScore(score);
  }

  protected onScaleMetricValueChange(id: string, value: number): void {
    this.form().setScaleMetricValue(id, value);
  }

  protected onCheckInToggle(id: string, checked: boolean): void {
    this.form().toggleCheckIn(id, checked);
  }

  protected onTagToggle(id: string, checked: boolean): void {
    this.form().toggleTag(id, checked);
  }

  protected onNoteChange(note: string): void {
    this.form().setNote(note);
  }
}
