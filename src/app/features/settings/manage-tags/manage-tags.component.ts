import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TagsState } from '../../../core/data/tags.state';
import { Tag, TAG_GROUP_COLORS, TagGroup } from '../../../core/data/models';

@Component({
  selector: 'app-manage-tags',
  imports: [FormsModule],
  templateUrl: './manage-tags.component.html',
  styleUrl: './manage-tags.component.scss',
})
export class ManageTagsComponent {
  tagsState = inject(TagsState);
  colorPresets = TAG_GROUP_COLORS;

  // Group Modal State
  showGroupModal = signal(false);
  editingGroup = signal<TagGroup | null>(null);
  groupFormLabel = signal('');
  groupFormColor = signal('#3b82f6');

  // Tag Modal State
  showTagModal = signal(false);
  editingTag = signal<Tag | null>(null);
  tagFormGroupId = signal('');
  tagFormLabel = signal('');

  openGroupModal(group?: TagGroup) {
    if (group) {
      this.editingGroup.set(group);
      this.groupFormLabel.set(group.label);
      this.groupFormColor.set(group.color);
    } else {
      this.editingGroup.set(null);
      this.groupFormLabel.set('');
      this.groupFormColor.set('#3b82f6');
    }
    this.showGroupModal.set(true);
  }

  saveGroup() {
    const label = this.groupFormLabel().trim();
    if (!label) return;
    const edit = this.editingGroup();
    if (edit) {
      this.tagsState.updateGroup(edit.id, { label, color: this.groupFormColor() });
    } else {
      this.tagsState.addGroup(label, this.groupFormColor());
    }
    this.closeGroupModal();
  }

  deleteGroup(id: string) {
    if (confirm('Delete group and all its tags?')) this.tagsState.deleteGroup(id);
  }

  closeGroupModal() {
    this.showGroupModal.set(false);
  }

  openTagModal(tag?: Tag) {
    if (tag) {
      this.editingTag.set(tag);
      this.tagFormGroupId.set(tag.groupId);
      this.tagFormLabel.set(tag.label);
    } else {
      this.editingTag.set(null);
      this.tagFormGroupId.set(this.tagsState.groups()[0]?.id || '');
      this.tagFormLabel.set('');
    }
    this.showTagModal.set(true);
  }

  saveTag() {
    const label = this.tagFormLabel().trim().replace(/^#/, ''); // Remove # if user typed it
    if (!label || !this.tagFormGroupId()) return;
    const edit = this.editingTag();
    if (edit) {
      this.tagsState.updateTag(edit.id, { label, groupId: this.tagFormGroupId() });
    } else {
      this.tagsState.addTag(label, this.tagFormGroupId());
    }
    this.closeTagModal();
  }

  deleteTag(id: string) {
    if (confirm('Delete tag?')) this.tagsState.deleteTag(id);
  }

  closeTagModal() {
    this.showTagModal.set(false);
  }
}
