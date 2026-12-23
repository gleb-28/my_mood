import { computed, inject, signal } from '@angular/core';
import { CheckInsState } from './check-in.state';
import { CHECK_IN_COLORS, CheckIn } from './check-in.models';

/** Form controller for adding/editing a check-in. */
export class CheckInForm {
  private state = inject(CheckInsState);

  readonly isOpen = signal(false);
  readonly editingId = signal<string | null>(null);

  readonly label = signal('');
  readonly icon = signal('');
  readonly isEmoji = signal(false);
  readonly color = signal(CHECK_IN_COLORS[0]);

  readonly isValid = computed(() => this.label().trim().length > 0);

  open(item?: CheckIn): void {
    if (item) {
      this.editingId.set(item.id);
      this.label.set(item.label);
      this.icon.set(item.icon);
      this.isEmoji.set(item.isEmoji);
      this.color.set(item.color);
    } else {
      this.editingId.set(null);
      this.resetFields();
    }
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
    this.editingId.set(null);
  }

  save(): void {
    if (!this.isValid()) return;

    const data = {
      label: this.label().trim(),
      icon: this.icon().trim(),
      isEmoji: this.isEmoji(),
      color: this.color(),
    };

    const editId = this.editingId();
    if (editId) {
      this.state.update(editId, data);
    } else {
      this.state.add({ id: 'custom-' + crypto.randomUUID(), ...data });
    }
    this.close();
  }

  private resetFields(): void {
    this.label.set('');
    this.icon.set('');
    this.isEmoji.set(false);
    this.color.set(CHECK_IN_COLORS[0]);
  }
}
