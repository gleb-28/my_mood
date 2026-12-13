import { Injectable, signal, computed } from '@angular/core';
import { Tag, TAG_GROUPS_STORAGE_KEY, TagGroup, TAGS_STORAGE_KEY } from './models';

@Injectable({ providedIn: 'root' })
export class TagsState {
  private _tags = signal<Tag[]>(this.loadFromStorage(TAGS_STORAGE_KEY));
  private _groups = signal<TagGroup[]>(this.loadFromStorage(TAG_GROUPS_STORAGE_KEY));

  readonly tags = this._tags.asReadonly();
  readonly groups = this._groups.asReadonly();

  // Get tags grouped by their group
  readonly groupedTags = computed(() => {
    const groups = this._groups().sort((a, b) => a.order - b.order);
    return groups.map((group) => ({
      group,
      tags: this._tags().filter((t) => t.groupId === group.id),
    }));
  });

  private loadFromStorage(key: string): any[] {
    try {
      const stored = localStorage.getItem(key);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  private saveToStorage(key: string, data: any[]) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  // Group methods
  addGroup(label: string, color: string) {
    const newGroup: TagGroup = {
      id: 'group-' + crypto.randomUUID(),
      label,
      order: this._groups().length,
      color,
    };
    this._groups.update((current) => [...current, newGroup]);
    this.saveToStorage(TAG_GROUPS_STORAGE_KEY, this._groups());
  }

  updateGroup(id: string, data: Partial<TagGroup>) {
    this._groups.update((current) => current.map((g) => (g.id === id ? { ...g, ...data } : g)));
    this.saveToStorage(TAG_GROUPS_STORAGE_KEY, this._groups());
  }

  deleteGroup(id: string) {
    this._groups.update((current) => current.filter((g) => g.id !== id));
    this._tags.update((current) => current.filter((t) => t.groupId !== id));
    this.saveToStorage(TAG_GROUPS_STORAGE_KEY, this._groups());
    this.saveToStorage(TAGS_STORAGE_KEY, this._tags());
  }

  // Tag methods
  addTag(label: string, groupId: string) {
    const newTag: Tag = { id: 'tag-' + crypto.randomUUID(), label, groupId };
    this._tags.update((current) => [...current, newTag]);
    this.saveToStorage(TAGS_STORAGE_KEY, this._tags());
  }

  updateTag(id: string, data: Partial<Tag>) {
    this._tags.update((current) => current.map((t) => (t.id === id ? { ...t, ...data } : t)));
    this.saveToStorage(TAGS_STORAGE_KEY, this._tags());
  }

  deleteTag(id: string) {
    this._tags.update((current) => current.filter((t) => t.id !== id));
    this.saveToStorage(TAGS_STORAGE_KEY, this._tags());
  }
}
