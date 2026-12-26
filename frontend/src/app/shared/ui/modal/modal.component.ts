import {
  Component,
  TemplateRef,
  ViewEncapsulation,
  effect,
  input,
  output,
  viewChild,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Subscription } from 'rxjs';

export type ModalSize = 'default' | 'wide';

/**
 * Dumb/presentational modal wrapping the Angular CDK Dialog.
 *
 * Owns no state: rendering is fully controlled by the `open` input and every
 * dismiss interaction (backdrop click, ESC) is delegated upwards via `closed`.
 *
 * Usage:
 * <app-modal [open]="form.isOpen()" (closed)="form.close()" title="Edit">
 *   ...content...
 * </app-modal>
 */
@Component({
  selector: 'app-modal',
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
  // CDK renders the overlay shell outside this component's DOM, so the root
  // modal classes (backdrop, overlay container) must not be emulated-scoped.
  changeDetection: ChangeDetectionStrategy.Eager,
  encapsulation: ViewEncapsulation.None,
})
export class ModalComponent implements OnDestroy {
  /** Whether the modal is shown. */
  readonly open = input(false);
  /** Optional heading rendered above the projected content. */
  readonly title = input('');
  /** Layout size: `default` is a small form dialog, `wide` fits rich content. */
  readonly size = input<ModalSize>('default');

  /** Emitted when the user dismisses the modal (backdrop click or ESC). */
  readonly closed = output<void>();

  private readonly dialog = inject(Dialog);
  private dialogRef: DialogRef | null = null;
  private dialogSubscriptions = new Subscription();

  private readonly templateRef = viewChild.required<TemplateRef<unknown>>('modalTemplate');

  constructor() {
    effect(() => {
      if (this.open()) {
        this.openDialog();
      } else {
        this.closeDialog();
      }
    });
  }

  private openDialog(): void {
    if (this.dialogRef) return;

    this.dialogRef = this.dialog.open(this.templateRef(), {
      hasBackdrop: true,
      // CDK's built-in backdrop/ESC close would dispose the overlay and complete its
      // event streams before our own subscribers run, so `closed` never reached the
      // parent and reopening the modal with the same state did nothing. Handle both
      // interactions ourselves via `dismiss()` instead.
      disableClose: true,
      autoFocus: 'first-tap',
      restoreFocus: true,
      panelClass: 'app-modal-panel',
      backdropClass: 'app-modal-backdrop',
    });

    this.dialogSubscriptions.add(this.dialogRef.backdropClick.subscribe(() => this.dismiss()));
    this.dialogSubscriptions.add(
      this.dialogRef.keydownEvents.subscribe((event) => {
        if (event.key === 'Escape') this.dismiss();
      }),
    );
  }

  private closeDialog(): void {
    this.dialogSubscriptions.unsubscribe();
    this.dialogSubscriptions = new Subscription();
    this.dialogRef?.close();
    this.dialogRef = null;
  }

  private dismiss(): void {
    this.closed.emit();
  }

  ngOnDestroy(): void {
    this.closeDialog();
  }
}
