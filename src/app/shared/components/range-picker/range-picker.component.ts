import { Component, input, output } from '@angular/core';
import { ScaleMetric } from '../../../features/scale-metrics/data/scale-metrics.models';
import { MatSliderModule } from '@angular/material/slider';

@Component({
  selector: 'app-range-picker',
  imports: [MatSliderModule],
  templateUrl: './range-picker.component.html',
  styleUrl: './range-picker.component.scss',
})
export class RangePickerComponent {
  config = input.required<ScaleMetric>();
  value = input<number | undefined>();
  valueChange = output<number>();

  onValueChange(value: number) {
    this.valueChange.emit(value);
  }
}
