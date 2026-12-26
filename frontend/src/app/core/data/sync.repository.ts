import { Injectable } from '@angular/core';
import { getDB } from './idb';
import {
  SyncMeta,
  nextSyncTimestamp,
  normalizeSyncMeta,
  observeSyncTimestamp,
  stampDeleted,
} from './sync.models';
import { MoodEntry, normalizeMoodEntry } from '@features/moods/data/mood.models';
import { SyncPayload } from './sync.payload';

/** Minimal object-store surface needed for bulk sync bookkeeping. */
export interface SyncRecordStore<T extends SyncMeta> {
  getAll(): Promise<T[]>;
  put(value: T): Promise<unknown>;
}

/** Soft-deletes every active record in a store, preserving existing tombstones. */
export async function clearSyncStore<T extends SyncMeta>(
  store: SyncRecordStore<T>,
  now = nextSyncTimestamp(),
): Promise<void> {
  const records = await store.getAll();
  for (const record of records) {
    if (record.isDeleted) continue;
    const updatedAt = Math.max(
      now,
      typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
        ? record.updatedAt
        : 0,
    );
    observeSyncTimestamp(updatedAt);
    await store.put({ ...record, updatedAt, isDeleted: true, dirty: true });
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
  now = nextSyncTimestamp(),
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

/** Read surface of the device-local syncState store. */
export interface SyncStateReader {
  get(key: string): Promise<{ key: string; value: number } | undefined>;
}

/** Minimal object-store surface for the device-local syncState store. */
export interface SyncStateStore extends SyncStateReader {
  put(value: { key: string; value: number }): Promise<unknown>;
}

export interface SyncClearState {
  /** Highest clear marker whose local effects have been applied. */
  appliedClearAt: number;
  /** Local clear operation still waiting for a successful push. */
  pendingClearAt: number;
}

const APPLIED_CLEAR_KEY = 'appliedClearAt';
const PENDING_CLEAR_KEY = 'pendingClearAt';

function normalizeClearValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/** Reads the clear markers stored atomically with the local records. */
export async function readClearState(store: SyncStateReader): Promise<SyncClearState> {
  const [applied, pending] = await Promise.all([
    store.get(APPLIED_CLEAR_KEY),
    store.get(PENDING_CLEAR_KEY),
  ]);
  return {
    appliedClearAt: normalizeClearValue(applied?.value),
    pendingClearAt: normalizeClearValue(pending?.value),
  };
}

/**
 * Marks a local clear marker as both applied locally and pending upload.
 * Used inside the same IndexedDB transaction that tombstones local records, so
 * a crash cannot leave the data cleared without the marker (or vice versa).
 */
export async function markLocalClear(
  store: SyncStateStore,
  clearedAt: number,
): Promise<SyncClearState> {
  const current = await readClearState(store);
  const timestamp = normalizeClearValue(clearedAt);
  const next: SyncClearState = {
    appliedClearAt: Math.max(current.appliedClearAt, timestamp),
    pendingClearAt: Math.max(current.pendingClearAt, timestamp),
  };
  await store.put({ key: APPLIED_CLEAR_KEY, value: next.appliedClearAt });
  if (next.pendingClearAt > 0) {
    await store.put({ key: PENDING_CLEAR_KEY, value: next.pendingClearAt });
  }
  return next;
}

/** Minimal object-store surface needed for LWW merging remote records. */
export interface SyncMergeStore<T extends SyncMeta & { id: string }> {
  get(key: string): Promise<T | undefined>;
  put(value: T): Promise<unknown>;
}

/**
 * Decides whether a remote record should replace a local one.
 *
 * Newer timestamps always win. At equal timestamps:
 * - a tombstone wins over an active record (delete wins ties);
 * - an otherwise equal remote record wins when the local row is clean, because
 *   the server is authoritative for already-synced copies;
 * - a dirty local write is kept and pushed afterwards (active/active equal
 *   writes are accepted by the server as last-writer-wins).
 */
export function shouldApplyRemote(local: SyncMeta | undefined, remote: SyncMeta): boolean {
  if (!local) return true;
  if (remote.updatedAt > local.updatedAt) return true;
  if (remote.updatedAt < local.updatedAt) return false;
  if (remote.isDeleted !== local.isDeleted) return remote.isDeleted;
  return local.dirty !== true;
}

/** Stable, key-sorted representation with local-only flags removed. */
function canonicalRecord(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalRecord);
  if (value === null || typeof value !== 'object') return value;
  const canonical: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    if (key === 'dirty') continue;
    const entry = (value as Record<string, unknown>)[key];
    if (entry !== undefined) canonical[key] = canonicalRecord(entry);
  }
  return canonical;
}

function isSameRecord(a: object, b: object): boolean {
  return JSON.stringify(canonicalRecord(a)) === JSON.stringify(canonicalRecord(b));
}

/**
 * Applies remote records to a store using last-write-wins with delete-wins
 * ties. Remote records are always stored clean (`dirty: false`); an identical
 * record already stored clean is skipped so self-echo pulls do not trigger a
 * state reload.
 */
export async function mergeSyncStore<T extends SyncMeta & { id: string }>(
  store: SyncMergeStore<T>,
  incoming: readonly T[],
): Promise<boolean> {
  let changed = false;
  for (const remote of incoming) {
    observeSyncTimestamp(remote.updatedAt);
    const local = await store.get(remote.id);
    if (!shouldApplyRemote(local, remote)) continue;
    if (local && local.dirty !== true && isSameRecord(local, remote)) continue;
    await store.put({ ...remote, dirty: false });
    changed = true;
  }
  return changed;
}

/** Removes the local-only pending-push marker before sending or exporting. */
function stripDirty<T extends SyncMeta>(record: T): T {
  const { dirty: _dirty, ...rest } = record;
  return rest as T;
}

interface ClearableStore {
  getAll(): Promise<Array<{ id: string; updatedAt: number }>>;
  clear(): Promise<unknown>;
  delete(key: string): Promise<unknown>;
}

/** Physically empties every data store in one transaction. */
async function clearAllDataStores(tx: {
  objectStore(name: (typeof SYNC_STORES)[number]): unknown;
}): Promise<boolean> {
  let changed = false;
  for (const name of SYNC_STORES) {
    const store = tx.objectStore(name) as ClearableStore;
    const records = await store.getAll();
    if (records.length > 0) {
      await store.clear();
      changed = true;
    }
  }
  return changed;
}

/** Physically removes every record at or before the active clear marker. */
async function deleteDataAtOrBelow(
  tx: { objectStore(name: (typeof SYNC_STORES)[number]): unknown },
  clearAt: number,
): Promise<boolean> {
  let changed = false;
  for (const name of SYNC_STORES) {
    const store = tx.objectStore(name) as ClearableStore;
    const records = await store.getAll();
    for (const record of records) {
      if (record.updatedAt <= clearAt) {
        await store.delete(record.id);
        changed = true;
      }
    }
  }
  return changed;
}

/**
 * Repairs missing/invalid metadata left by pre-sync records or an interrupted
 * migration, persisting the fix before the client builds its push payload.
 */
async function normalizeSyncStore<T extends SyncMeta & { id: string }>(
  store: SyncRecordStore<T>,
  records: T[],
  now: number,
  fallback?: (record: T) => number,
): Promise<T[]> {
  const normalized: T[] = [];
  for (const record of records) {
    const fixed = normalizeSyncMeta(record, now, fallback?.(record) ?? now) as T;
    if (
      fixed.updatedAt !== record.updatedAt ||
      fixed.isDeleted !== record.isDeleted ||
      fixed.dirty !== record.dirty
    ) {
      await store.put(fixed);
    }
    normalized.push(fixed);
  }
  return normalized;
}

/**
 * Normalizes mood entries before they are pushed or merged: repairs sync
 * metadata, keeps the canonical `day`, and re-anchors `timestamp` to the local
 * start of that day so entries stay on the same calendar date across timezones.
 */
async function normalizeMoodStore(
  store: SyncMergeStore<MoodEntry>,
  records: MoodEntry[],
  now: number,
): Promise<MoodEntry[]> {
  const normalized: MoodEntry[] = [];
  for (const record of records) {
    const withMeta = normalizeSyncMeta(
      record,
      now,
      record.loggedAt || record.timestamp,
    ) as MoodEntry;
    const fixed = normalizeMoodEntry(withMeta);
    if (
      fixed.updatedAt !== record.updatedAt ||
      fixed.isDeleted !== record.isDeleted ||
      fixed.dirty !== record.dirty ||
      fixed.day !== record.day ||
      fixed.timestamp !== record.timestamp
    ) {
      await store.put(fixed);
    }
    normalized.push(fixed);
  }
  return normalized;
}

const SYNC_STORES = [
  'moods',
  'scaleMetrics',
  'checkIns',
  'tags',
  'tagGroups',
  'appSettings',
] as const;

/** Cross-store IndexedDB access used by the sync client. */
@Injectable({ providedIn: 'root' })
export class SyncRepository {
  /**
   * Atomic snapshot of every stored record (including tombstones), or only the
   * locally modified records still awaiting push when `onlyDirty` is true.
   * Normalizes metadata before returning and strips the local-only `dirty` flag.
   */
  async snapshot(onlyDirty = false): Promise<SyncPayload> {
    const db = await getDB();
    const tx = db.transaction(SYNC_STORES, 'readwrite');
    const [moods, scaleMetrics, checkIns, tags, tagGroups, appSettings] = await Promise.all([
      tx.objectStore('moods').getAll(),
      tx.objectStore('scaleMetrics').getAll(),
      tx.objectStore('checkIns').getAll(),
      tx.objectStore('tags').getAll(),
      tx.objectStore('tagGroups').getAll(),
      tx.objectStore('appSettings').getAll(),
    ]);
    const now = Date.now();
    const repaired = {
      moods: await normalizeMoodStore(tx.objectStore('moods'), moods, now),
      scaleMetrics: await normalizeSyncStore(tx.objectStore('scaleMetrics'), scaleMetrics, now),
      checkIns: await normalizeSyncStore(tx.objectStore('checkIns'), checkIns, now),
      tags: await normalizeSyncStore(tx.objectStore('tags'), tags, now),
      tagGroups: await normalizeSyncStore(tx.objectStore('tagGroups'), tagGroups, now),
      appSettings: await normalizeSyncStore(tx.objectStore('appSettings'), appSettings, now),
    };
    await tx.done;
    const select = <T extends SyncMeta>(records: T[]): T[] =>
      (onlyDirty ? records.filter((record) => record.dirty === true) : records).map(stripDirty);
    return {
      moods: select(repaired.moods),
      scaleMetrics: select(repaired.scaleMetrics),
      checkIns: select(repaired.checkIns),
      tags: select(repaired.tags),
      tagGroups: select(repaired.tagGroups),
      appSettings: select(repaired.appSettings),
    };
  }

  /**
   * Clears the local-only `dirty` flag on records that were just pushed. A
   * record modified while the push was in flight keeps its flag because its
   * metadata no longer matches the sent payload (local writes use a strictly
   * increasing logical timestamp).
   */
  async markPushed(payload: SyncPayload): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(SYNC_STORES, 'readwrite');

    const clearStore = async <T extends SyncMeta & { id: string }>(
      store: SyncMergeStore<T>,
      records: readonly T[],
    ): Promise<void> => {
      for (const sent of records) {
        const stored = await store.get(sent.id);
        if (!stored || stored.dirty !== true) continue;
        if (stored.updatedAt !== sent.updatedAt || stored.isDeleted !== sent.isDeleted) continue;
        await store.put({ ...stored, dirty: false });
      }
    };

    await clearStore(tx.objectStore('moods'), payload.moods);
    await clearStore(tx.objectStore('scaleMetrics'), payload.scaleMetrics);
    await clearStore(tx.objectStore('checkIns'), payload.checkIns);
    await clearStore(tx.objectStore('tags'), payload.tags);
    await clearStore(tx.objectStore('tagGroups'), payload.tagGroups);
    await clearStore(tx.objectStore('appSettings'), payload.appSettings);

    await tx.done;
  }

  /** Reads the device-local clear markers. */
  async getClearState(): Promise<SyncClearState> {
    const db = await getDB();
    const tx = db.transaction('syncState', 'readonly');
    const state = await readClearState(tx.objectStore('syncState'));
    await tx.done;
    return state;
  }

  /** Persists a locally initiated clear marker (used for legacy migration). */
  async markLocalClear(clearedAt: number): Promise<SyncClearState> {
    if (!(clearedAt > 0)) return this.getClearState();
    const db = await getDB();
    const tx = db.transaction('syncState', 'readwrite');
    const state = await markLocalClear(tx.objectStore('syncState'), clearedAt);
    await tx.done;
    return state;
  }

  /** Clears the pending marker after a push acknowledged `sentAt` (or newer). */
  async clearPendingClear(sentAt: number): Promise<void> {
    const db = await getDB();
    const tx = db.transaction('syncState', 'readwrite');
    const store = tx.objectStore('syncState');
    const state = await readClearState(store);
    if (state.pendingClearAt > 0 && state.pendingClearAt <= sentAt) {
      await store.put({ key: PENDING_CLEAR_KEY, value: 0 });
    }
    await tx.done;
  }

  /**
   * Applies a remote/global clear marker before merging pulled records.
   *
   * When the marker advances past `appliedClearAt` (a new clear happened on
   * another device), every local record is physically deleted regardless of its
   * timestamp. This also wipes clock-ahead local records the clearing device
   * never saw. Legitimate post-clear records pulled from the server are merged
   * afterwards, so they survive. Records at or before the marker are removed on
   * every later cycle by `deleteAtOrBelow`.
   */
  async applyClearMarker(
    serverClearedAt: number,
  ): Promise<{ changed: boolean; clearAt: number; clearState: SyncClearState }> {
    const db = await getDB();
    const tx = db.transaction([...SYNC_STORES, 'syncState'], 'readwrite');
    const stateStore = tx.objectStore('syncState');
    const state = await readClearState(stateStore);
    const clearAt = Math.max(
      typeof serverClearedAt === 'number' && Number.isFinite(serverClearedAt) && serverClearedAt > 0
        ? serverClearedAt
        : 0,
      state.pendingClearAt,
    );
    let changed = false;

    if (clearAt > 0) {
      observeSyncTimestamp(clearAt);
      if (clearAt > state.appliedClearAt) {
        changed = await clearAllDataStores(tx);
        state.appliedClearAt = clearAt;
        await stateStore.put({ key: APPLIED_CLEAR_KEY, value: clearAt });
      }
    }

    await tx.done;
    return { changed, clearAt, clearState: state };
  }

  /**
   * Physically removes local records at or before the active clear marker.
   * Runs after merging so stale pulled records (or records below a pending
   * local clear) cannot reappear.
   */
  async deleteAtOrBelow(clearAt: number): Promise<boolean> {
    if (!(clearAt > 0)) return false;
    const db = await getDB();
    const tx = db.transaction(SYNC_STORES, 'readwrite');
    const changed = await deleteDataAtOrBelow(tx, clearAt);
    await tx.done;
    return changed;
  }

  /** Atomically merges pulled records with LWW; returns whether anything changed. */
  async mergeRemote(payload: SyncPayload): Promise<boolean> {
    const db = await getDB();
    const tx = db.transaction(SYNC_STORES, 'readwrite');

    let changed = false;
    const moodStore = tx.objectStore('moods');
    for (const mood of payload.moods) {
      const remote = normalizeMoodEntry({
        ...normalizeSyncMeta(mood, mood.updatedAt),
        dirty: false,
      });
      observeSyncTimestamp(remote.updatedAt);
      const local = await moodStore.get(remote.id);
      if (!shouldApplyRemote(local, remote)) continue;
      if (local && local.dirty !== true && isSameRecord(local, remote)) continue;
      await moodStore.put(remote);
      changed = true;
    }
    if (await mergeSyncStore(tx.objectStore('scaleMetrics'), payload.scaleMetrics)) {
      changed = true;
    }
    if (await mergeSyncStore(tx.objectStore('checkIns'), payload.checkIns)) {
      changed = true;
    }
    if (await mergeSyncStore(tx.objectStore('tags'), payload.tags)) changed = true;
    if (await mergeSyncStore(tx.objectStore('tagGroups'), payload.tagGroups)) changed = true;
    if (await mergeSyncStore(tx.objectStore('appSettings'), payload.appSettings)) {
      changed = true;
    }

    await tx.done;
    return changed;
  }
}
