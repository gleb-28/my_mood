import { Component, input, ChangeDetectionStrategy } from '@angular/core';

export type SpinnerSize = 'sm' | 'md' | 'lg';

/**
 * Dumb loading spinner. Renders the global `.g-spinner` Material icon.
 *
 * Usage:
 *   <app-spinner />
 *   <app-spinner size="sm" />
 */
@Component({
  selector: 'app-spinner',
  standalone: true,
  template: `
    <span
      class="material-icons g-spinner"
      [class.spinner-sm]="size() === 'sm'"
      [class.spinner-md]="size() === 'md'"
      [class.spinner-lg]="size() === 'lg'"
      aria-hidden="true"
      >autorenew</span
    >
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }

    .spinner-sm {
      font-size: 1rem;
    }

    .spinner-md {
      font-size: 1.5rem;
    }

    .spinner-lg {
      font-size: 2.5rem;
    }
  `,
})
export class SpinnerComponent {
  readonly size = input<SpinnerSize>('md');
}
