import { inject, signal } from '@angular/core';
import { TagsState } from './tag.state';
import { Tag, TagGroup, TAG_GROUP_COLORS } from './tag.models';

const DEFAULT_COLOR = TAG_GROUP_COLORS[0];

/** Form controller for adding/editing a tag group. */
export class TagGroupForm {
  private state = inject(TagsState);

  readonly isOpen = signal(false);
  readonly editing = signal<TagGroup | null>(null);
  readonly label = signal('');
  readonly color = signal(DEFAULT_COLOR);

  open(group?: TagGroup): void {
    if (group) {
      this.editing.set(group);
      this.label.set(group.label);
      this.color.set(group.color);
    } else {
      this.editing.set(null);
      this.label.set('');
      this.color.set(DEFAULT_COLOR);
    }
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  save(): void {
    const label = this.label().trim();
    if (!label) return;

    const edit = this.editing();
    if (edit) {
      this.state.updateGroup(edit.id, { label, color: this.color() });
    } else {
      this.state.addGroup(label, this.color());
    }
    this.close();
  }
}

/** Form controller for adding/editing a tag. */
export class TagForm {
  private state = inject(TagsState);

  readonly isOpen = signal(false);
  readonly editing = signal<Tag | null>(null);
  readonly groupId = signal('');
  readonly label = signal('');

  open(tag?: Tag): void {
    if (tag) {
      this.editing.set(tag);
      this.groupId.set(tag.groupId);
      this.label.set(tag.label);
    } else {
      this.editing.set(null);
      this.groupId.set(this.state.groups()[0]?.id ?? '');
      this.label.set('');
    }
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  save(): void {
    const label = this.label().trim().replace(/^#/, ''); // Strip leading #
    const groupId = this.groupId();
    if (!label || !groupId) return;

    const edit = this.editing();
    if (edit) {
      this.state.updateTag(edit.id, { label, groupId });
    } else {
      this.state.addTag(label, groupId);
    }
    this.close();
  }
}
