import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';

/**
 * Collapsible accordion section. Renders a header (via projected content)
 * and a smoothly collapsing body.
 *
 * Usage:
 *   <app-accordion [open]="expanded()" (toggle)="toggle()">
 *     <div accordionHeader>…header content…</div>
 *     <div accordionBody>…body content…</div>
 *   </app-accordion>
 */
@Component({
  selector: 'app-accordion',
  standalone: true,
  templateUrl: './accordion.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './accordion.component.scss',
})
export class AccordionComponent {
  /** Whether the body is expanded. */
  open = input<boolean>(false);

  /** Emits when the header is clicked (parent owns the expanded state). */
  toggle = output<void>();
}
