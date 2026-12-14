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
}
