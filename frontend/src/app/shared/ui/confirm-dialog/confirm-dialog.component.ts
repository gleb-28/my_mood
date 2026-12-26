import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { ModalComponent } from '@shared/ui/modal/modal.component';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
}

/**
 * Confirmation prompt rendered through the shared CDK-backed `ModalComponent`.
 * `DialogService` mounts it imperatively and resolves on `answered`.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './confirm-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './confirm-dialog.component.scss',
})
export class ConfirmDialogComponent {
  readonly data = input.required<ConfirmDialogData>();
  readonly answered = output<boolean>();

  private settled = false;

  protected answer(confirmed: boolean): void {
    if (this.settled) return;
    this.settled = true;
    this.answered.emit(confirmed);
  }
}
