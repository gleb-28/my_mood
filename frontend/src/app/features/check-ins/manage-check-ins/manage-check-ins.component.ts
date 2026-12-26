import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { CHECK_IN_COLORS, CheckIn } from '@features/check-ins/data/check-in.models';
import { CheckInForm } from '@features/check-ins/data/check-in-form';
import { DialogService } from '@shared/services/dialog.service';
import { ModalComponent } from '@shared/ui/modal/modal.component';

@Component({
  selector: 'app-manage-check-ins',
  imports: [FormsModule, ModalComponent],
  templateUrl: './manage-check-ins.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './manage-check-ins.component.scss',
})
export class ManageCheckInsComponent {
  state = inject(CheckInsState);
  private dialogService = inject(DialogService);
  protected form = new CheckInForm();

  colorPresets = CHECK_IN_COLORS;

  // Aliases so the template stays declarative.
  editingId = this.form.editingId;
  isModalOpen = this.form.isOpen;
  formLabel = this.form.label;
  formIcon = this.form.icon;
  formIsEmoji = this.form.isEmoji;
  formColor = this.form.color;

  isValid(): boolean {
    return this.form.isValid();
  }

  openModal(item?: CheckIn) {
    this.form.open(item);
  }

  save() {
    this.form.save();
  }

  closeModal() {
    this.form.close();
  }

  async confirmDelete(item: CheckIn) {
    const confirmed = await this.dialogService.confirm({
      title: 'delete check-in?',
      message: `are you sure you want to delete check-in "${item.label}"?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      await this.state.delete(item.id);
    }
  }
}
