import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckInState } from '../../../core/data/check-in.state';
import { CHECK_INS_COLORS, CheckInDefinition } from '../../../core/data/mood.model';

@Component({
  selector: 'app-manage-check-ins',
  imports: [FormsModule],
  templateUrl: './manage-check-ins.component.html',
  styleUrl: './manage-check-ins.component.scss',
})
export class ManageCheckInsComponent {
  state = inject(CheckInState);
  colorPresets = CHECK_INS_COLORS;

  isModalOpen = signal(false);
  editingId = signal<string | null>(null);
  formLabel = signal('');
  formIcon = signal('');
  formIsEmoji = signal(false);
  formColor = signal('#3b82f6');

  isValid(): boolean {
    return this.formLabel().trim().length > 0;
  }

  openModal(item?: CheckInDefinition) {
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
      this.state.updateCustom(editId, data);
    } else {
      this.state.addCustom({ id: 'custom-' + crypto.randomUUID(), ...data });
    }
    this.closeModal();
  }

  confirmDelete(item: CheckInDefinition) {
    if (confirm(`Delete "${item.label}"?`)) {
      this.state.deleteCustom(item.id);
    }
  }

  closeModal() {
    this.isModalOpen.set(false);
  }
}
