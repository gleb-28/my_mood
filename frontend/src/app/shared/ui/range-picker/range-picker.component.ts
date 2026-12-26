import { Component, computed, input, output, ChangeDetectionStrategy } from '@angular/core';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';

@Component({
  selector: 'app-range-picker',
  templateUrl: './range-picker.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './range-picker.component.scss',
})
export class RangePickerComponent {
  config = input.required<ScaleMetric>();
  value = input<number | undefined>();
  valueChange = output<number>();

  protected readonly progress = computed(() => {
    const { min, max } = this.config();
    const value = this.value() ?? min;
    if (max <= min) return 0;
    return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  });

  protected onValueChange(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value)) this.valueChange.emit(value);
  }
}
