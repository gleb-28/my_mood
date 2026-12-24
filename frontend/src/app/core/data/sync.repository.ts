import { SyncMeta, stampDeleted } from './sync.models';

/** Minimal object-store surface needed for bulk sync bookkeeping. */
export interface SyncRecordStore<T extends SyncMeta> {
  getAll(): Promise<T[]>;
  put(value: T): Promise<unknown>;
}

/** Soft-deletes every active record in a store, preserving existing tombstones. */
export async function clearSyncStore<T extends SyncMeta>(
  store: SyncRecordStore<T>,
  now = Date.now(),
): Promise<void> {
  const records = await store.getAll();
  for (const record of records) {
    if (!record.isDeleted) await store.put(stampDeleted(record, now));
  }
}

/**
 * Replaces the active records in a store with `incoming` while retaining
 * tombstones for existing records that are absent from `incoming`.
 * Incoming records are written as-is (their metadata is preserved).
 */
export async function replaceSyncStore<T extends SyncMeta & { id: string }>(
  store: SyncRecordStore<T>,
  incoming: T[],
  now = Date.now(),
): Promise<void> {
  const incomingIds = new Set(incoming.map((record) => record.id));
  const existing = await store.getAll();
  for (const record of existing) {
    if (!record.isDeleted && !incomingIds.has(record.id)) {
      await store.put(stampDeleted(record, now));
    }
  }
  for (const record of incoming) await store.put(record);
}
