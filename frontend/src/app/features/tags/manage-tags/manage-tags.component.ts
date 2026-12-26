import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TagsState } from '@features/tags/data/tag.state';
import { Tag, TAG_GROUP_COLORS, TagGroup } from '@features/tags/data/tag.models';
import { TagForm, TagGroupForm } from '@features/tags/data/tag-form';
import { DialogService } from '@shared/services/dialog.service';
import { ModalComponent } from '@shared/ui/modal/modal.component';

@Component({
  selector: 'app-manage-tags',
  imports: [FormsModule, ModalComponent],
  templateUrl: './manage-tags.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './manage-tags.component.scss',
})
export class ManageTagsComponent {
  tagsState = inject(TagsState);
  private dialogService = inject(DialogService);

  protected groupForm = new TagGroupForm();
  protected tagForm = new TagForm();

  colorPresets = TAG_GROUP_COLORS;

  // Aliases so the template stays declarative.
  showGroupModal = this.groupForm.isOpen;
  editingGroup = this.groupForm.editing;
  groupFormLabel = this.groupForm.label;
  groupFormColor = this.groupForm.color;

  showTagModal = this.tagForm.isOpen;
  editingTag = this.tagForm.editing;
  tagFormGroupId = this.tagForm.groupId;
  tagFormLabel = this.tagForm.label;

  openGroupModal(group?: TagGroup) {
    this.groupForm.open(group);
  }

  saveGroup() {
    this.groupForm.save();
  }

  closeGroupModal() {
    this.groupForm.close();
  }

  openTagModal(tag?: Tag) {
    this.tagForm.open(tag);
  }

  saveTag() {
    this.tagForm.save();
  }

  closeTagModal() {
    this.tagForm.close();
  }

  async deleteGroup(group: TagGroup) {
    const confirmed = await this.dialogService.confirm({
      title: 'delete tag group?',
      message: `this will delete the group "${group.label}" and all tags inside it. are you sure?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      await this.tagsState.deleteGroup(group.id);
    }
  }

  async deleteTag(tag: Tag) {
    const confirmed = await this.dialogService.confirm({
      title: 'delete tag?',
      message: `are you sure you want to delete "${tag.label}" tag?`,
      confirmText: 'delete',
      isDanger: true,
    });

    if (confirmed) {
      await this.tagsState.deleteTag(tag.id);
    }
  }
}
