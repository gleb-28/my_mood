import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';

/**
 * Dumb period navigation: previous chevron, centered label, next chevron.
 * The label is passed in by the parent (e.g. "December 2026", "2026").
 * Pressing the label emits `labelClick` so the parent can open a period picker.
 */
@Component({
  selector: 'app-period-nav',
  standalone: true,
  templateUrl: './period-nav.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './period-nav.component.scss',
})
export class PeriodNavComponent {
  readonly label = input.required<string>();

  readonly previous = output<void>();
  readonly next = output<void>();
  readonly labelClick = output<void>();
}
