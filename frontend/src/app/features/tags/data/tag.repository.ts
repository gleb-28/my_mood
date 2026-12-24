import { Injectable, inject } from '@angular/core';
import { getDB, getStore } from '@core/data/idb';
import { stampActive, stampDeleted } from '@core/data/sync.models';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { clearSyncStore, replaceSyncStore } from '@core/data/sync.repository';
import { Tag, TagGroup, TagGroupInput, TagInput } from './tag.models';

@Injectable({ providedIn: 'root' })
export class TagRepository {
  private syncTrigger = inject(SyncTriggerService);

  // -- Groups --

  async getGroups(): Promise<TagGroup[]> {
    const store = await getStore('tagGroups');
    const groups = await store.index('by-order').getAll();
    return groups.filter((group) => !group.isDeleted);
  }

  /** Every group including soft-delete tombstones (for sync). */
  async getGroupsIncludingDeleted(): Promise<TagGroup[]> {
    const store = await getStore('tagGroups');
    return store.getAll();
  }

  async putGroup(group: TagGroupInput | TagGroup): Promise<TagGroup> {
    const store = await getStore('tagGroups', 'readwrite');
    const saved: TagGroup = stampActive(group);
    await store.put(saved);
    this.syncTrigger.notify();
    return saved;
  }

  /** Writes a group with its existing metadata preserved (sync/restore). */
  async putGroupRaw(group: TagGroup): Promise<void> {
    const store = await getStore('tagGroups', 'readwrite');
    await store.put(group);
    this.syncTrigger.notify();
  }

  /** Soft-deletes a group and every active tag that belonged to it. */
  async deleteGroup(id: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    const now = Date.now();

    const groupStore = tx.objectStore('tagGroups');
    const group = await groupStore.get(id);
    if (group && !group.isDeleted) {
      await groupStore.put(stampDeleted(group, now));
    }

    const tagStore = tx.objectStore('tags');
    const tags = await tagStore.index('by-group').getAll(id);
    for (const tag of tags) {
      if (!tag.isDeleted) await tagStore.put(stampDeleted(tag, now));
    }
    await tx.done;
    this.syncTrigger.notify();
  }

  // -- Tags --

  async getTags(): Promise<Tag[]> {
    const store = await getStore('tags');
    const tags = await store.getAll();
    return tags.filter((tag) => !tag.isDeleted);
  }

  /** Every tag including soft-delete tombstones (for sync). */
  async getTagsIncludingDeleted(): Promise<Tag[]> {
    const store = await getStore('tags');
    return store.getAll();
  }

  async putTag(tag: TagInput | Tag): Promise<Tag> {
    const store = await getStore('tags', 'readwrite');
    const saved: Tag = stampActive(tag);
    await store.put(saved);
    this.syncTrigger.notify();
    return saved;
  }

  /** Writes a tag with its existing metadata preserved (sync/restore). */
  async putTagRaw(tag: Tag): Promise<void> {
    const store = await getStore('tags', 'readwrite');
    await store.put(tag);
    this.syncTrigger.notify();
  }

  /** Inserts several tags, optionally creating a group in the same transaction. */
  async putMany(
    tags: (TagInput | Tag)[],
    group?: TagGroupInput | TagGroup,
  ): Promise<{ group?: TagGroup; tags: Tag[] }> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    const now = Date.now();
    let savedGroup: TagGroup | undefined;
    if (group) {
      savedGroup = stampActive(group, now);
      await tx.objectStore('tagGroups').put(savedGroup);
    }
    const savedTags: Tag[] = tags.map((tag) => stampActive(tag, now));
    const tagStore = tx.objectStore('tags');
    for (const tag of savedTags) await tagStore.put(tag);
    await tx.done;
    this.syncTrigger.notify();
    return { group: savedGroup, tags: savedTags };
  }

  /** Soft-delete a tag by id. */
  async deleteTag(id: string): Promise<void> {
    const store = await getStore('tags', 'readwrite');
    const existing = await store.get(id);
    if (!existing || existing.isDeleted) return;
    await store.put(stampDeleted(existing));
    this.syncTrigger.notify();
  }

  /** Replaces groups/tags (preserving metadata); removed active ones become tombstones. */
  async replaceAll(groups: TagGroup[], tags: Tag[]): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    await replaceSyncStore(tx.objectStore('tagGroups'), groups);
    await replaceSyncStore(tx.objectStore('tags'), tags);
    await tx.done;
    this.syncTrigger.notify();
  }

  /** Soft-deletes all active tag groups and tags. */
  async clear(): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    await clearSyncStore(tx.objectStore('tags'));
    await clearSyncStore(tx.objectStore('tagGroups'));
    await tx.done;
    this.syncTrigger.notify();
  }

  private db() {
    return getDB();
  }
}
