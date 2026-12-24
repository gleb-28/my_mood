import { Injectable } from '@angular/core';
import { getDB } from './idb';
import { SyncMeta, normalizeSyncMeta, stampDeleted } from './sync.models';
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

/** Minimal object-store surface needed for LWW merging remote records. */
export interface SyncMergeStore<T extends SyncMeta & { id: string }> {
  get(key: string): Promise<T | undefined>;
  put(value: T): Promise<unknown>;
}

/**
 * Applies remote records to a store using last-write-wins.
 *
 * A remote record overwrites the local row only when its `updatedAt` is
 * strictly newer (or the local row is absent). Equal timestamps keep the local
 * record; the subsequent push then sends the local tie winner to the backend,
 * whose upsert accepts `incoming.updatedAt >= stored.updated_at`.
 */
export async function mergeSyncStore<T extends SyncMeta & { id: string }>(
  store: SyncMergeStore<T>,
  incoming: readonly T[],
): Promise<boolean> {
  let changed = false;
  for (const remote of incoming) {
    const local = await store.get(remote.id);
    const localUpdatedAt =
      local && typeof local.updatedAt === 'number' && Number.isFinite(local.updatedAt)
        ? local.updatedAt
        : 0;
    if (!local || remote.updatedAt > localUpdatedAt) {
      await store.put(remote);
      changed = true;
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
    if (fixed.updatedAt !== record.updatedAt || fixed.isDeleted !== record.isDeleted) {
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
  /** Atomic snapshot of every stored record, including tombstones. */
  async snapshot(): Promise<SyncPayload> {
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
    return repaired;
  }

  /** Atomically merges pulled records with LWW; returns whether anything changed. */
  async mergeRemote(payload: SyncPayload): Promise<boolean> {
    const db = await getDB();
    const tx = db.transaction(SYNC_STORES, 'readwrite');

    let changed = false;
    const moodStore = tx.objectStore('moods');
    for (const mood of payload.moods) {
      const remote = normalizeMoodEntry(normalizeSyncMeta(mood, mood.updatedAt));
      const local = await moodStore.get(remote.id);
      const localUpdatedAt =
        local && typeof local.updatedAt === 'number' && Number.isFinite(local.updatedAt)
          ? local.updatedAt
          : 0;
      // Also repair legacy rows that lack the canonical day (or whose day was
      // shifted by a pre-fix cross-timezone sync) at an equal updatedAt.
      const repairsDay = remote.updatedAt === localUpdatedAt && local?.day !== remote.day;
      if (!local || remote.updatedAt > localUpdatedAt || repairsDay) {
        await moodStore.put(remote);
        changed = true;
      }
    }
    if (await mergeSyncStore(tx.objectStore('scaleMetrics'), payload.scaleMetrics)) {
      changed = true;
    }
    if (await mergeSyncStore(tx.objectStore('checkIns'), payload.checkIns)) {
      changed = true;
    }
    if (await mergeSyncStore(tx.objectStore('tags'), payload.tags)) changed = true;
    if (await mergeSyncStore(tx.objectStore('tagGroups'), payload.tagGroups)) {
      changed = true;
    }
    if (await mergeSyncStore(tx.objectStore('appSettings'), payload.appSettings)) {
      changed = true;
    }

    await tx.done;
    return changed;
  }
}
