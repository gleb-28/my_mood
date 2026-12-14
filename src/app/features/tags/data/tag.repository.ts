import { Injectable } from '@angular/core';
import { getDB, getStore } from '../../../core/data/idb';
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

  async deleteTag(id: string): Promise<void> {
    const store = await getStore('tags', 'readwrite');
    await store.delete(id);
  }

  private db() {
    return getDB();
  }
}
