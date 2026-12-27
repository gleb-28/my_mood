import { Injectable, computed, inject, signal } from '@angular/core';
import { TagRepository } from './tag.repository';
import { Tag, TagGroup, TagGroupInput, TagInput } from './tag.models';
import { normalizeSyncMeta } from '@core/data/sync.models';
import { NotificationService } from '@core/services/notification.service';
import { normalizeTagGroupColor } from '@shared/helpers/color-tokens';

function normalizeGroup(group: TagGroup): TagGroup {
  const color = normalizeTagGroupColor(group.color);
  return color === group.color ? group : { ...group, color };
}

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
      this._groups.set(groups.map(normalizeGroup));
      this._tags.set(tags);
    } catch (e) {
      this._error.set('Failed to load tags.');
    } finally {
      this._isLoading.set(false);
    }
  }

  // -- Groups --

  async addGroup(label: string, color: string): Promise<TagGroup | undefined> {
    const group: TagGroupInput = {
      id: 'group-' + crypto.randomUUID(),
      label,
      order: this._groups().length,
      color: normalizeTagGroupColor(color),
    };
    try {
      const saved = await this.repo.putGroup(group);
      this._groups.update((current) => [...current, saved]);
      this.notify.success(`added group ${saved.label}`);
      return saved;
    } catch (e) {
      this._error.set('Failed to add group.');
      this.notify.error('failed to add tag group');
      return undefined;
    }
  }

  async updateGroup(id: string, data: Partial<TagGroupInput>) {
    const existing = this._groups().find((g) => g.id === id);
    if (!existing) return;
    const updated = {
      ...existing,
      ...data,
      ...(data.color === undefined ? {} : { color: normalizeTagGroupColor(data.color) }),
    };
    try {
      const saved = await this.repo.putGroup(updated);
      this._groups.update((current) => current.map((g) => (g.id === id ? saved : g)));
      this.notify.success(`updated group ${saved.label}`);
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
    const tag: TagInput = { id: 'tag-' + crypto.randomUUID(), label, groupId };
    try {
      const saved = await this.repo.putTag(tag);
      this._tags.update((current) => [...current, saved]);
      this.notify.success(`added #${saved.label}`);
      return saved;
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

    let newGroup: TagGroupInput | undefined;
    let groupId: string;
    if ('id' in group) {
      groupId = group.id;
    } else {
      newGroup = {
        id: 'group-' + crypto.randomUUID(),
        label: group.label,
        order: this._groups().length,
        color: normalizeTagGroupColor(group.color),
      };
      groupId = newGroup.id;
    }

    const tags: TagInput[] = labels.map((label) => ({
      id: 'tag-' + crypto.randomUUID(),
      label,
      groupId,
    }));

    try {
      const saved = await this.repo.putMany(tags, newGroup);
      const savedGroup = saved.group;
      if (savedGroup) this._groups.update((current) => [...current, savedGroup]);
      this._tags.update((current) => [...current, ...saved.tags]);
      const count = saved.tags.length === 1 ? '1 tag' : `${saved.tags.length} tags`;
      this.notify.success(
        savedGroup ? `added group ${savedGroup.label} and ${count}` : `added ${count}`,
      );
      return { group: savedGroup, tags: saved.tags };
    } catch (e) {
      this._error.set('Failed to add tags.');
      this.notify.error('failed to add tags');
      return { tags: [] };
    }
  }

  async updateTag(id: string, data: Partial<TagInput>) {
    const existing = this._tags().find((t) => t.id === id);
    if (!existing) return;
    const updated = { ...existing, ...data };
    try {
      const saved = await this.repo.putTag(updated);
      this._tags.update((current) => current.map((t) => (t.id === id ? saved : t)));
      this.notify.success(`updated #${saved.label}`);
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
    const now = Date.now();
    const normalizedGroups = groups.map((group) => normalizeSyncMeta(normalizeGroup(group), now));
    const normalizedTags = tags.map((tag) => normalizeSyncMeta(tag, now));
    try {
      await this.repo.replaceAll(normalizedGroups, normalizedTags);
      this._groups.set(normalizedGroups.filter((group) => !group.isDeleted));
      this._tags.set(normalizedTags.filter((tag) => !tag.isDeleted));
    } catch (e) {
      this._error.set('Failed to import tags.');
      await this.load();
      throw e;
    }
  }

  /** Soft-deletes all tag groups and tags. */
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
