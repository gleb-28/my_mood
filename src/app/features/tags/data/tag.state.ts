import { Injectable, computed, inject, signal } from '@angular/core';
import { TagRepository } from './tag.repository';
import { Tag, TagGroup } from './tag.models';
import { NotificationService } from '@core/services/notification.service';

@Injectable({ providedIn: 'root' })
export class TagsState {
  private repo = inject(TagRepository);
  private notify = inject(NotificationService);

  private _tags = signal<Tag[]>([]);
  private _groups = signal<TagGroup[]>([]);
  private _isLoading = signal(false);
  private _error = signal<string | null>(null);

  readonly tags = this._tags.asReadonly();
  readonly groups = this._groups.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly error = this._error.asReadonly();

  // Get tags grouped by their group
  readonly groupedTags = computed(() => {
    const groups = [...this._groups()].sort((a, b) => a.order - b.order);
    const tagsByGroup = new Map<string, Tag[]>();
    for (const tag of this._tags()) {
      const groupTags = tagsByGroup.get(tag.groupId);
      if (groupTags) groupTags.push(tag);
      else tagsByGroup.set(tag.groupId, [tag]);
    }
    return groups.map((group) => ({
      group,
      tags: tagsByGroup.get(group.id) ?? [],
    }));
  });

  /** Resolves stored tag ids to their tag + owning group, dropping unknown ones. */
  resolve(ids: string[] | undefined): { tag: Tag; group: TagGroup }[] {
    if (!ids) return [];
    return ids.flatMap((id) => {
      const tag = this._tags().find((t) => t.id === id);
      if (!tag) return [];
      const group = this._groups().find((g) => g.id === tag.groupId);
      return group ? [{ tag, group }] : [];
    });
  }

  async load(): Promise<void> {
    this._isLoading.set(true);
    this._error.set(null);
    try {
      const [groups, tags] = await Promise.all([this.repo.getGroups(), this.repo.getTags()]);
      this._groups.set(groups);
      this._tags.set(tags);
    } catch (e) {
      this._error.set('Failed to load tags.');
    } finally {
      this._isLoading.set(false);
    }
  }

  // -- Groups --

  async addGroup(label: string, color: string): Promise<TagGroup | undefined> {
    const group: TagGroup = {
      id: 'group-' + crypto.randomUUID(),
      label,
      order: this._groups().length,
      color,
    };
    try {
      await this.repo.putGroup(group);
      this._groups.update((current) => [...current, group]);
      this.notify.success(`added group ${group.label}`);
      return group;
    } catch (e) {
      this._error.set('Failed to add group.');
      this.notify.error('failed to add tag group');
      return undefined;
    }
  }

  async updateGroup(id: string, data: Partial<TagGroup>) {
    const existing = this._groups().find((g) => g.id === id);
    if (!existing) return;
    const updated: TagGroup = { ...existing, ...data };
    try {
      await this.repo.putGroup(updated);
      this._groups.update((current) => current.map((g) => (g.id === id ? updated : g)));
      this.notify.success(`updated group ${updated.label}`);
    } catch (e) {
      this._error.set('Failed to update group.');
      this.notify.error('failed to update tag group');
    }
  }

  async deleteGroup(id: string) {
    const removed = this._groups().find((g) => g.id === id);
    try {
      await this.repo.deleteGroup(id);
      this._groups.update((current) => current.filter((g) => g.id !== id));
      this._tags.update((current) => current.filter((t) => t.groupId !== id));
      this.notify.success(`deleted group ${removed?.label ?? ''}`.trim());
    } catch (e) {
      this._error.set('Failed to delete group.');
      this.notify.error('failed to delete tag group');
    }
  }

  // -- Tags --

  async addTag(label: string, groupId: string): Promise<Tag | undefined> {
    const tag: Tag = { id: 'tag-' + crypto.randomUUID(), label, groupId };
    try {
      await this.repo.putTag(tag);
      this._tags.update((current) => [...current, tag]);
      this.notify.success(`added #${tag.label}`);
      return tag;
    } catch (e) {
      this._error.set('Failed to add tag.');
      this.notify.error('failed to add tag');
      return undefined;
    }
  }

  /**
   * Bulk-creates tags in one transaction. Pass an existing group id or a new
   * group definition; emits a single notification for the whole batch.
   */
  async addMany(
    labels: string[],
    group: { id: string } | { label: string; color: string },
  ): Promise<{ group?: TagGroup; tags: Tag[] }> {
    if (labels.length === 0) return { tags: [] };

    let newGroup: TagGroup | undefined;
    let groupId: string;
    if ('id' in group) {
      groupId = group.id;
    } else {
      newGroup = {
        id: 'group-' + crypto.randomUUID(),
        label: group.label,
        order: this._groups().length,
        color: group.color,
      };
      groupId = newGroup.id;
    }

    const tags: Tag[] = labels.map((label) => ({
      id: 'tag-' + crypto.randomUUID(),
      label,
      groupId,
    }));

    try {
      await this.repo.putMany(tags, newGroup);
      if (newGroup) this._groups.update((current) => [...current, newGroup]);
      this._tags.update((current) => [...current, ...tags]);
      const count = tags.length === 1 ? '1 tag' : `${tags.length} tags`;
      this.notify.success(
        newGroup ? `added group ${newGroup.label} and ${count}` : `added ${count}`,
      );
      return { group: newGroup, tags };
    } catch (e) {
      this._error.set('Failed to add tags.');
      this.notify.error('failed to add tags');
      return { tags: [] };
    }
  }

  async updateTag(id: string, data: Partial<Tag>) {
    const existing = this._tags().find((t) => t.id === id);
    if (!existing) return;
    const updated: Tag = { ...existing, ...data };
    try {
      await this.repo.putTag(updated);
      this._tags.update((current) => current.map((t) => (t.id === id ? updated : t)));
      this.notify.success(`updated #${updated.label}`);
    } catch (e) {
      this._error.set('Failed to update tag.');
      this.notify.error('failed to update tag');
    }
  }

  async deleteTag(id: string) {
    const removed = this._tags().find((t) => t.id === id);
    try {
      await this.repo.deleteTag(id);
      this._tags.update((current) => current.filter((t) => t.id !== id));
      this.notify.success(`deleted #${removed?.label ?? ''}`.trim());
    } catch (e) {
      this._error.set('Failed to delete tag.');
      this.notify.error('failed to delete tag');
    }
  }

  /** Replaces all tag groups and tags (used by backup import). */
  async replaceAll(groups: TagGroup[], tags: Tag[]) {
    try {
      await this.repo.replaceAll(groups, tags);
      this._groups.set(groups);
      this._tags.set(tags);
    } catch (e) {
      this._error.set('Failed to import tags.');
      await this.load();
      throw e;
    }
  }

  /** Deletes all tag groups and tags. */
  async clear() {
    try {
      await this.repo.clear();
      this._groups.set([]);
      this._tags.set([]);
    } catch (e) {
      this._error.set('Failed to clear tags.');
      throw e;
    }
  }
}
