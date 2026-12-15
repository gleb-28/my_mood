import { Injectable } from '@angular/core';
import { getStore } from '../../../core/data/idb';
import { CheckIn } from './check-in.models';

@Injectable({ providedIn: 'root' })
export class CheckInsRepository {
  async getAll(): Promise<CheckIn[]> {
    const store = await getStore('checkIns');
    return store.getAll();
  }

  /** Insert or update a check-in. */
  async put(checkIn: CheckIn): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    await store.put(checkIn);
  }

  async delete(id: string): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    await store.delete(id);
  }

  /** Replaces all stored check-ins with the given list. */
  async replaceAll(checkIns: CheckIn[]): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    const tx = store.transaction;
    await store.clear();
    for (const checkIn of checkIns) await store.put(checkIn);
    await tx.done;
  }

  async clear(): Promise<void> {
    const store = await getStore('checkIns', 'readwrite');
    await store.clear();
  }
}
