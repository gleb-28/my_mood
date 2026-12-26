import { openDB, DBSchema, IDBPDatabase, IDBPObjectStore, StoreNames, unwrap } from 'idb';
import { MoodEntry, normalizeMoodEntry } from '@features/moods/data/mood.models';
import { AppSettings } from '@features/settings/data/app-settings.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { CheckIn } from '@features/check-ins/data/check-in.models';
import { Tag, TagGroup } from '@features/tags/data/tag.models';
import { normalizeSyncMeta } from './sync.models';

/**
 * Complete database schema with all stores.
 *
 * This is the single source of truth for the IndexedDB layout. Each feature
 * owns its own store(s) definition here; the stores themselves are only
 * accessed through the feature repositories.
 */
export interface MoodTrackerDBSchema extends DBSchema {
  moods: {
    key: string;
    value: MoodEntry;
    indexes: {
      'by-timestamp': number;
    };
  };
  appSettings: {
    key: string;
    value: AppSettings;
  };
  scaleMetrics: {
    key: string;
    value: ScaleMetric;
  };
  checkIns: {
    key: string;
    value: CheckIn;
  };
  tags: {
    key: string;
    value: Tag;
    indexes: {
      'by-group': string;
    };
  };
  tagGroups: {
    key: string;
    value: TagGroup;
    indexes: {
      'by-order': number;
    };
  };
  /** Device-local sync bookkeeping (clear markers), not synchronized. */
  syncState: {
    key: string;
    value: SyncStateRecord;
  };
}

/** Single numeric value stored in the device-local syncState store. */
export interface SyncStateRecord {
  key: string;
  value: number;
}

const DB_NAME = 'my_mood';
// v9 re-runs the idempotent upgrade to repair databases that reached v8
// without the syncState store (e.g. an interrupted/partial v8 upgrade).
const DB_VERSION = 9;

const SYNC_STORE_NAMES = [
  'moods',
  'appSettings',
  'scaleMetrics',
  'checkIns',
  'tags',
  'tagGroups',
] as const;

let dbPromise: Promise<IDBPDatabase<MoodTrackerDBSchema>> | null = null;

/**
 * Returns the shared, lazily-initialized database connection.
 * Every repository goes through this so there is a single connection.
 */
export function getDB(): Promise<IDBPDatabase<MoodTrackerDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<MoodTrackerDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, _newVersion, transaction) {
        const raw = db as unknown as IDBDatabase;

        if (!raw.objectStoreNames.contains('moods')) {
          const moodStore = db.createObjectStore('moods', { keyPath: 'id' });
          moodStore.createIndex('by-timestamp', 'timestamp');
        }
        if (!raw.objectStoreNames.contains('appSettings')) {
          db.createObjectStore('appSettings', { keyPath: 'id' });
        }
        if (!raw.objectStoreNames.contains('scaleMetrics')) {
          db.createObjectStore('scaleMetrics', { keyPath: 'id' });
        }
        if (!raw.objectStoreNames.contains('checkIns')) {
          db.createObjectStore('checkIns', { keyPath: 'id' });
        }
        if (!raw.objectStoreNames.contains('tags')) {
          const tagStore = db.createObjectStore('tags', { keyPath: 'id' });
          tagStore.createIndex('by-group', 'groupId');
        }
        if (!raw.objectStoreNames.contains('tagGroups')) {
          const groupStore = db.createObjectStore('tagGroups', { keyPath: 'id' });
          groupStore.createIndex('by-order', 'order');
        }
        if (!raw.objectStoreNames.contains('syncState')) {
          db.createObjectStore('syncState', { keyPath: 'key' });
        }

        // v5/v6: backfill sync metadata on all pre-existing records. v6 re-runs
        // the repair because the original v5 migration did not actually write
        // to records (it used raw cursor callbacks on idb's wrapped transaction).
        // v7: add the timezone-independent `day` key to existing moods.
        // v8: mark all existing records dirty so the first incremental sync
        // uploads local data that predates the dirty-flag protocol, and add the
        // device-local syncState store for atomic clear markers.
        // v9: re-run only the idempotent store/index repair above (no backfill)
        // so any database that reached v8 without syncState gets it created.
        if (oldVersion > 0 && oldVersion < 8) {
          backfillRecords(unwrap(transaction) as IDBTransaction, oldVersion < 6);
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Adds `updatedAt` and `isDeleted` to every existing record missing valid
 * metadata (when `syncMeta` is true). Mood entries use their original
 * `loggedAt` (falling back to day timestamp), so pre-sync history keeps a
 * meaningful modification time; other stores use the migration time.
 *
 * Also adds the timezone-independent `day` key to mood entries (v7), deriving
 * it from the local calendar date of their stored timestamp, and marks every
 * pre-v8 record `dirty` so it is uploaded by an incremental sync.
 *
 * Must receive the native IDBTransaction (via `unwrap`), because idb's wrapped
 * store turns `openCursor()` into a Promise instead of an IDBRequest.
 */
function backfillRecords(tx: IDBTransaction, syncMeta: boolean): void {
  const now = Date.now();
  for (const storeName of SYNC_STORE_NAMES) {
    const store = tx.objectStore(storeName);
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;

      const original = cursor.value;
      let value = original;
      if (syncMeta) {
        const record = original as { loggedAt?: unknown; timestamp?: unknown };
        const fallback =
          storeName === 'moods'
            ? typeof record.loggedAt === 'number'
              ? record.loggedAt
              : typeof record.timestamp === 'number'
                ? record.timestamp
                : now
            : now;
        value = normalizeSyncMeta(original, now, fallback);
      }
      value = { ...(value as Record<string, unknown>), dirty: true };
      if (storeName === 'moods') {
        value = normalizeMoodEntry(value as unknown as MoodEntry);
      }

      if (value !== original) {
        const update = cursor.update(value);
        update.onsuccess = () => cursor.continue();
      } else {
        cursor.continue();
      }
    };
  }
}

/** Typed object store for a given store name and transaction mode. */
export async function getStore<
  K extends StoreNames<MoodTrackerDBSchema>,
  M extends IDBTransactionMode = 'readonly',
>(storeName: K, mode: M = 'readonly' as M) {
  const db = await getDB();
  const tx = db.transaction(storeName, mode);
  return tx.objectStore(storeName) as unknown as IDBPObjectStore<MoodTrackerDBSchema, [K], K, M>;
}
