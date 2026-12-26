import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';

/**
 * iOS-style on/off switch.
 *
 * Usage:
 *   <app-toggle [checked]="isActive()" (checkedChange)="toggle()" />
 */
@Component({
  selector: 'app-toggle',
  standalone: true,
  templateUrl: './toggle.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './toggle.component.scss',
})
export class ToggleComponent {
  checked = input<boolean>(false);
  disabled = input<boolean>(false);
  checkedChange = output<boolean>();

  onChange(event: Event) {
    const value = (event.target as HTMLInputElement).checked;
    this.checkedChange.emit(value);
  }
}
