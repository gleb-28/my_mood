import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MOOD_SCALE, MoodScore, UserMetric } from '../../core/data/mood.model';
import { MoodState } from '../../core/data/mood.state';
import { RangePickerComponent } from '../../shared/components/range-picker/range-picker.component';
import { MetricConfigState } from '../../core/data/metric-config.state';
import { LoggedAtPipe } from '../../shared/pipes/logged-at.pipe';
import { TextareaAutoResizeDirective } from '../../shared/directives/textarea-auto-resize.directive';

@Component({
  selector: 'app-log',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RangePickerComponent,
    LoggedAtPipe,
    TextareaAutoResizeDirective,
  ],
  templateUrl: './log.component.html',
  styleUrl: './log.component.scss',
})
export class LogComponent {
  private moodState = inject(MoodState);

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  protected selectedScore = signal<MoodScore | undefined>(undefined);
  protected note = signal('');
  protected isSaving = signal(false);
  protected isEditing = signal(false);
  protected today = new Date();

  protected metricConfigState = inject(MetricConfigState);
  protected selectedMetricValues = signal<Record<string, number>>({});
  protected activeMetricDefinitions = this.metricConfigState.definitions;

  ngOnInit() {
    this.initializeForm();
  }

  private initializeForm() {
    const entry = this.moodState.todayEntry();
    if (entry) {
      this.selectedScore.set(entry.score);
      this.note.set(entry.note || '');
      if (entry.metrics && entry.metrics.length > 0) {
        const metricsRecord = Object.fromEntries(
          entry.metrics.map((m) => [m.definitionId, m.value]),
        );
        this.selectedMetricValues.set(metricsRecord);
      } else {
        this.selectedMetricValues.set({});
      }
    }
  }

  todayEntry() {
    return this.moodState.todayEntry();
  }

  selectMood(score: MoodScore) {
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
      await this.moodState.saveTodayEntry(
        score,
        this.buildMetricInstances(),
        this.note() || undefined,
      );
      // Exit edit mode after successful save
      this.isEditing.set(false);
    } finally {
      this.isSaving.set(false);
    }
  }

  onMetricValueChange(definitionId: string, value: number) {
    this.selectedMetricValues.update((current) => ({ ...current, [definitionId]: value }));
  }

  private buildMetricInstances(): UserMetric[] {
    const values = this.selectedMetricValues();
    return this.activeMetricDefinitions().flatMap((def) => {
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

  formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
