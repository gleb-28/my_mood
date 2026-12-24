/**
 * Metadata carried by every syncable record and exchanged with /api/sync.
 *
 * The backend uses last-write-wins: a record is applied when its `updatedAt`
 * is greater than or equal to the stored one. Deletions are kept as
 * tombstones (`isDeleted: true`) instead of removing the row, so they can be
 * propagated to other devices.
 */
export interface SyncMeta {
  /** Unix milliseconds of the last local or remote modification. */
  updatedAt: number;
  /** True when this record is a soft-delete tombstone. */
  isDeleted: boolean;
}

/** A syncable record without its repository-managed metadata. */
export type SyncInput<T extends SyncMeta> = Omit<T, keyof SyncMeta>;

/** Stamps a local create/update as active at `now`. */
export function stampActive<T extends object>(record: T, now = Date.now()): T & SyncMeta {
  return { ...record, updatedAt: now, isDeleted: false };
}

/** Stamps an existing record as a soft-delete tombstone at `now`. */
export function stampDeleted<T extends SyncMeta>(record: T, now = Date.now()): T {
  return { ...record, updatedAt: now, isDeleted: true };
}

/**
 * Adds missing/invalid sync metadata while preserving valid values. Used for
 * IndexedDB migrations and legacy backups whose records predate sync.
 */
export function normalizeSyncMeta<T extends object>(
  record: T,
  now = Date.now(),
  fallbackUpdatedAt = now,
): T & SyncMeta {
  const partial = record as Partial<SyncMeta>;
  const fallback =
    Number.isFinite(fallbackUpdatedAt) && fallbackUpdatedAt > 0 ? fallbackUpdatedAt : now;
  const updatedAt =
    typeof partial.updatedAt === 'number' &&
    Number.isFinite(partial.updatedAt) &&
    partial.updatedAt > 0
      ? partial.updatedAt
      : fallback;

  return {
    ...record,
    updatedAt,
    isDeleted: partial.isDeleted === true,
  };
}
