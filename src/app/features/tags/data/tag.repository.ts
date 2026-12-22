import { Injectable } from '@angular/core';
import { getDB, getStore } from '@core/data/idb';
import { Tag, TagGroup } from './tag.models';

@Injectable({ providedIn: 'root' })
export class TagRepository {
  // -- Groups --

  async getGroups(): Promise<TagGroup[]> {
    const store = await getStore('tagGroups');
    return store.index('by-order').getAll();
  }

  async putGroup(group: TagGroup): Promise<void> {
    const store = await getStore('tagGroups', 'readwrite');
    await store.put(group);
  }

  /** Deletes a group and every tag that belonged to it. */
  async deleteGroup(id: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    const tagStore = tx.objectStore('tags');
    const tagIds = await tagStore.index('by-group').getAllKeys(id);
    for (const tagId of tagIds) {
      await tagStore.delete(tagId);
    }
    await tx.objectStore('tagGroups').delete(id);
    await tx.done;
  }

  // -- Tags --

  async getTags(): Promise<Tag[]> {
    const store = await getStore('tags');
    return store.getAll();
  }

  async putTag(tag: Tag): Promise<void> {
    const store = await getStore('tags', 'readwrite');
    await store.put(tag);
  }

  /** Inserts several tags, optionally creating a group in the same transaction. */
  async putMany(tags: Tag[], group?: TagGroup): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    if (group) await tx.objectStore('tagGroups').put(group);
    const tagStore = tx.objectStore('tags');
    for (const tag of tags) await tagStore.put(tag);
    await tx.done;
  }

  async deleteTag(id: string): Promise<void> {
    const store = await getStore('tags', 'readwrite');
    await store.delete(id);
  }

  /** Replaces all tag groups and tags with the given sets (single transaction). */
  async replaceAll(groups: TagGroup[], tags: Tag[]): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    const tagStore = tx.objectStore('tags');
    const groupStore = tx.objectStore('tagGroups');
    await tagStore.clear();
    await groupStore.clear();
    for (const group of groups) await groupStore.put(group);
    for (const tag of tags) await tagStore.put(tag);
    await tx.done;
  }

  /** Deletes all tag groups and tags. */
  async clear(): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['tags', 'tagGroups'], 'readwrite');
    await tx.objectStore('tags').clear();
    await tx.objectStore('tagGroups').clear();
    await tx.done;
  }

  private db() {
    return getDB();
  }
}
