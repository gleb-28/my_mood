import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckInsState } from '../../check-ins/data/check-in.state';
import { CHECK_IN_COLORS, CheckIn } from '../../check-ins/data/check-in.models';
import { DialogService } from '../../../shared/services/dialog.service';

@Component({
  selector: 'app-manage-check-ins',
  imports: [FormsModule],
  templateUrl: './manage-check-ins.component.html',
  styleUrl: './manage-check-ins.component.scss',
})
export class ManageCheckInsComponent {
  state = inject(CheckInsState);
  private dialogService = inject(DialogService);
  colorPresets = CHECK_IN_COLORS;

  isModalOpen = signal(false);
  editingId = signal<string | null>(null);
  formLabel = signal('');
  formIcon = signal('');
  formIsEmoji = signal(false);
  formColor = signal('#3b82f6');

  isValid(): boolean {
    return this.formLabel().trim().length > 0;
  }

  openModal(item?: CheckIn) {
    if (item) {
      this.editingId.set(item.id);
      this.formLabel.set(item.label);
      this.formIcon.set(item.icon);
      this.formIsEmoji.set(item.isEmoji);
      this.formColor.set(item.color);
    } else {
      this.editingId.set(null);
      this.formLabel.set('');
      this.formIcon.set('');
      this.formIsEmoji.set(false);
      this.formColor.set('#3b82f6');
    }
    this.isModalOpen.set(true);
  }

  save() {
    if (!this.isValid()) return;
    const data = {
      label: this.formLabel().trim(),
      icon: this.formIcon().trim(),
      isEmoji: this.formIsEmoji(),
      color: this.formColor(),
    };

    const editId = this.editingId();
    if (editId) {
      this.state.update(editId, data);
    } else {
      this.state.add({ id: 'custom-' + crypto.randomUUID(), ...data });
    }
    this.closeModal();
  }

  async confirmDelete(item: CheckIn) {
    const confirmed = await this.dialogService.confirm({
      title: 'delete check-in?',
      message: `are you sure you want to delete check-in "${item.label}"?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      this.state.delete(item.id);
    }
  }

  closeModal() {
    this.isModalOpen.set(false);
  }
}
