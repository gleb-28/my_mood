import { computed, inject, signal } from '@angular/core';
import { ScaleMetricsState } from './scale-metrics.state';
import { ScaleMetric, SCALE_METRIC_COLORS } from './scale-metrics.models';

const DEFAULT_COLOR = SCALE_METRIC_COLORS[0];

/**
 * Form controller for adding/editing a custom scale metric.
 * Owns the modal signals, validation and the add-vs-update save logic.
 */
export class ScaleMetricForm {
  private state = inject(ScaleMetricsState);

  readonly isOpen = signal(false);
  readonly editingId = signal<string | null>(null);

  readonly label = signal('');
  readonly min = signal(1);
  readonly max = signal(10);
  readonly icon = signal('');
  readonly isEmoji = signal(false);
  readonly color = signal(DEFAULT_COLOR);

  readonly isValid = computed(() => {
    const label = this.label().trim();
    const min = this.min();
    const max = this.max();
    return label.length > 0 && min >= 1 && max <= 10 && min < max;
  });

  open(metric?: ScaleMetric): void {
    if (metric) {
      this.editingId.set(metric.id);
      this.label.set(metric.label);
      this.min.set(metric.min);
      this.max.set(metric.max);
      this.icon.set(metric.icon);
      this.isEmoji.set(metric.isEmoji ?? false);
      this.color.set(metric.color);
    } else {
      this.resetFields();
      this.editingId.set(null);
    }
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
    this.editingId.set(null);
    this.resetFields();
  }

  /** Validates and saves the current form values (add or update). */
  save(): void {
    if (!this.isValid()) return;

    const data = {
      label: this.label().trim(),
      min: this.min(),
      max: this.max(),
      icon: this.icon().trim(),
      color: this.color(),
      isEmoji: this.isEmoji(),
    };

    const editId = this.editingId();
    if (editId) {
      this.state.update(editId, data);
    } else {
      this.state.add({ id: 'custom-' + crypto.randomUUID(), ...data, isPreset: false });
    }
    this.close();
  }

  private resetFields(): void {
    this.label.set('');
    this.min.set(3);
    this.max.set(10);
    this.icon.set('');
    this.isEmoji.set(false);
    this.color.set(DEFAULT_COLOR);
  }
}
