import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import {
  SCALE_METRIC_COLORS,
  SCALE_METRIC_PRESETS,
  ScaleMetric,
} from '@features/scale-metrics/data/scale-metrics.models';
import { ScaleMetricForm } from '@features/scale-metrics/data/scale-metric-form';
import { ToggleComponent } from '@shared/ui/toggle/toggle.component';
import { DialogService } from '@shared/services/dialog.service';
import { ModalComponent } from '@shared/ui/modal/modal.component';

@Component({
  selector: 'app-manage-scale-metrics',
  imports: [FormsModule, ToggleComponent, ModalComponent],
  templateUrl: './manage-scale-metrics.component.html',
  styleUrl: './manage-scale-metrics.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class ManageScaleMetricsComponent {
  state = inject(ScaleMetricsState);
  private dialogService = inject(DialogService);
  protected form = new ScaleMetricForm();

  allPresets = SCALE_METRIC_PRESETS;
  colorPresets = SCALE_METRIC_COLORS;

  // Aliases so the template stays declarative.
  editingScaleMetricId = this.form.editingId;
  isModalOpen = this.form.isOpen;
  formLabel = this.form.label;
  formMin = this.form.min;
  formMax = this.form.max;
  formIcon = this.form.icon;
  formIsEmoji = this.form.isEmoji;
  formColor = this.form.color;

  isValid(): boolean {
    return this.form.isValid();
  }

  openModal(metric?: ScaleMetric) {
    this.form.open(metric);
  }

  saveCustomScaleMetric() {
    this.form.save();
  }

  closeModal() {
    this.form.close();
  }

  async confirmDelete(metric: ScaleMetric) {
    const confirmed = await this.dialogService.confirm({
      title: 'delete scale tracker?',
      message: `are you sure you want to delete "${metric.label}" scale tracker?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      await this.state.delete(metric.id);
    }
  }
}
