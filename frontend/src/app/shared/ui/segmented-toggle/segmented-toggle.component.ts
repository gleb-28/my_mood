import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';

/** One choice in a {@link SegmentedToggleComponent}. */
export interface SegmentedToggleOption<T extends string | number = string> {
  id: T;
  label: string;
  /** Optional material icon name — when present the button shows the icon only. */
  icon?: string;
  /** Optional router link — when present the button navigates instead of emitting. */
  link?: string | readonly unknown[];
}

/**
 * Dumb segmented toggle: a row of mutually exclusive buttons, one highlighted as active.
 * Used by the History range switch (week / month / year) and the Settings week-start
 * toggle (sunday / monday).
 *
 * - Without `link` on an option, clicking emits `activeChange` with the option id.
 * - With `link`, the button is a `routerLink` (real anchor-like navigation).
 * - `stretch` makes the control fill its container with equal-width buttons; without it
 *   the group is shrink-to-fit (as used inline in a settings row).
 */
@Component({
  selector: 'app-segmented-toggle',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './segmented-toggle.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './segmented-toggle.component.scss',
})
export class SegmentedToggleComponent<T extends string | number = string> {
  readonly options = input.required<readonly SegmentedToggleOption<T>[]>();
  readonly active = input.required<T>();
  /** Stretch to full width with equal-width buttons. */
  readonly stretch = input<boolean>(false);
  /** Compact sizing for dense headers/toolbars. */
  readonly size = input<'sm' | 'md'>('md');
  /**
   * Style of the active segment: `primary` (filled accent) or `secondary` (outlined,
   * e.g. to hint that pressing the active range jumps back to the current period).
   */
  readonly activeVariant = input<'primary' | 'secondary'>('primary');

  readonly activeChange = output<T>();
}
