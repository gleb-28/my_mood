import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CheckIn, MOOD_SCALE, MoodScore, UserMetric } from '../../core/data/models';
import { MoodState } from '../../core/data/mood.state';
import { RangePickerComponent } from '../../shared/components/range-picker/range-picker.component';
import { MetricConfigState } from '../../core/data/metric-config.state';
import { LoggedAtPipe } from '../../shared/pipes/logged-at.pipe';
import { TextareaAutoResizeDirective } from '../../shared/directives/textarea-auto-resize.directive';
import { CheckInState } from '../../core/data/check-in.state';
import { TagsState } from '../../core/data/tags.state';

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
  protected checkInState = inject(CheckInState);
  protected tagsState = inject(TagsState);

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
  protected activeCheckIns = this.checkInState.definitions;
  protected selectedCheckIns = signal<string[]>([]);

  protected groupedTags = this.tagsState.groupedTags;
  protected selectedTags = signal<string[]>([]);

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
        this.selectedCheckIns.set(entry.checkIns?.map((c) => c.definitionId) || []);
        this.selectedTags.set(entry.tags || []);
      } else {
        this.selectedMetricValues.set({});
        this.selectedCheckIns.set([]);
        this.selectedTags.set([]);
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
        this.buildCheckInInstances(),
        this.selectedTags(),
        this.note() || '',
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

  formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
