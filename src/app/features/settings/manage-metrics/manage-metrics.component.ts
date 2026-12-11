import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MetricConfigState } from '../../../core/data/metric-config.state';
import { CUSTOM_METRIC_COLORS, METRIC_PRESETS } from '../../../core/data/mood.model';
import { UserMetricDefinition } from '../../../core/data/mood.model';

@Component({
  selector: 'app-manage-metrics',
  imports: [FormsModule],
  templateUrl: './manage-metrics.component.html',
  styleUrl: './manage-metrics.component.scss',
  standalone: true,
})
export class ManageMetricsComponent {
  state = inject(MetricConfigState);

  // Master list of presets to show in the toggle list
  allPresets: UserMetricDefinition[] = METRIC_PRESETS;
  editingMetricId = signal<string | null>(null);

  colorPresets = CUSTOM_METRIC_COLORS;

  // Modal State
  isModalOpen = signal(false);
  formLabel = signal('');
  formMin = signal(1);
  formMax = signal(10);
  formIcon = signal('');
  formIsEmoji = signal(false);
  formColor = signal('#3b82f6');

  isValid(): boolean {
    const label = this.formLabel().trim();
    const min = this.formMin();
    const max = this.formMax();

    return label.length > 0 && min >= 1 && max <= 10 && min < max;
  }

  openModal(metric?: UserMetricDefinition) {
    if (metric) {
      // EDIT MODE: Populate form with existing data
      this.editingMetricId.set(metric.id);
      this.formLabel.set(metric.label);
      this.formMin.set(metric.min);
      this.formMax.set(metric.max);
      this.formIcon.set(metric.icon);
      this.formIsEmoji.set(metric.isEmoji || false);
      this.formColor.set(metric.color);
    } else {
      // ADD MODE: Reset form
      this.editingMetricId.set(null);
      this.formLabel.set('');
      this.formMin.set(3);
      this.formMax.set(10);
      this.formIcon.set('');
      this.formIsEmoji.set(false);
      this.formColor.set('#3b82f6');
    }
    this.isModalOpen.set(true);
  }

  saveCustomMetric() {
    if (!this.isValid()) return;

    const metricData = {
      label: this.formLabel().trim(),
      min: this.formMin(),
      max: this.formMax(),
      icon: this.formIcon().trim(),
      color: this.formColor(),
      isEmoji: this.formIsEmoji(),
    };

    const editId = this.editingMetricId();
    if (editId) {
      // UPDATE existing
      this.state.updateCustomMetric(editId, metricData);
    } else {
      // ADD new
      this.state.addCustomMetric({
        id: 'custom-' + crypto.randomUUID(),
        ...metricData,
        isPreset: false,
      });
    }
    this.closeModal();
  }

  confirmDelete(metric: UserMetricDefinition) {
    const confirmed = confirm(`delete "${metric.label}"?`);
    if (confirmed) {
      this.state.deleteCustomMetric(metric.id);
    }
  }

  closeModal() {
    this.isModalOpen.set(false);
    this.editingMetricId.set(null); // Reset edit state

    // Reset form
    this.formLabel.set('');
    this.formMin.set(1);
    this.formMax.set(10);
    this.formIcon.set('');
    this.formIsEmoji.set(false);
    this.formColor.set('#3b82f6');
  }
}
