import { Component, input, output } from '@angular/core';
import { UserMetricDefinition } from '../../../core/data/mood.model';
import { MatSliderModule } from '@angular/material/slider';

@Component({
  selector: 'app-range-picker',
  imports: [MatSliderModule],
  templateUrl: './range-picker.component.html',
  styleUrl: './range-picker.component.scss',
})
export class RangePickerComponent {
  config = input.required<UserMetricDefinition>();
  value = input<number | undefined>();
  valueChange = output<number>();

  onValueChange(value: number) {
    this.valueChange.emit(value);
  }
}
