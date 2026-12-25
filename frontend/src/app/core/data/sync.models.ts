/**
 * Metadata carried by every syncable record and exchanged with /api/sync.
 *
 * The backend uses last-write-wins by `updatedAt` (deletes win ties), while
 * tombstones (`isDeleted: true`) propagate deletions instead of removing rows.
 * Local writes also set the local-only `dirty` flag so incremental sync can push
 * just the changed records.
 */
export interface SyncMeta {
  /** Unix milliseconds of the last local or remote modification. */
  updatedAt: number;
  /** True when this record is a soft-delete tombstone. */
  isDeleted: boolean;
  /**
   * Local-only pending-push marker. Set by every local write, cleared after a
   * successful push, and stripped before sending or exporting data.
   */
  dirty?: boolean;
}

/** A syncable record without its repository-managed metadata. */
export type SyncInput<T extends SyncMeta> = Omit<T, keyof SyncMeta>;

// Logical clock raised by stamping writes and by observing remote timestamps.
// It keeps new local edits newer than server records/clear markers even when the
// device clock is behind, and makes same-millisecond edits distinct.
let logicalClock = 0;

function isValidTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Raises the local logical clock to at least `timestamp`. */
export function observeSyncTimestamp(timestamp: number): void {
  if (isValidTimestamp(timestamp) && timestamp > logicalClock) {
    logicalClock = timestamp;
  }
}

/**
 * Returns the next local write timestamp: at least `minimum`, and strictly
 * greater than every timestamp previously observed on this page.
 */
export function nextSyncTimestamp(minimum = Date.now()): number {
  logicalClock = Math.max(minimum, logicalClock + 1);
  return logicalClock;
}

function previousUpdatedAt(record: object): number {
  const value = (record as Partial<SyncMeta>).updatedAt;
  return isValidTimestamp(value) ? value : 0;
}

/** Stamps a local create/update as active and marks it for push. */
export function stampActive<T extends object>(record: T, now = Date.now()): T & SyncMeta {
  const updatedAt = nextSyncTimestamp(Math.max(now, previousUpdatedAt(record)));
  return { ...record, updatedAt, isDeleted: false, dirty: true };
}

/** Stamps an existing record as a soft-delete tombstone and marks it for push. */
export function stampDeleted<T extends SyncMeta>(record: T, now = Date.now()): T {
  const updatedAt = nextSyncTimestamp(Math.max(now, previousUpdatedAt(record)));
  return { ...record, updatedAt, isDeleted: true, dirty: true };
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
  const fallback = isValidTimestamp(fallbackUpdatedAt) ? fallbackUpdatedAt : now;
  const updatedAt = isValidTimestamp(partial.updatedAt) ? partial.updatedAt : fallback;
  observeSyncTimestamp(updatedAt);

  return {
    ...record,
    updatedAt,
    isDeleted: partial.isDeleted === true,
    dirty: partial.dirty === true,
  };
}
