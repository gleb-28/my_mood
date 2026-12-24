import { openDB, DBSchema, IDBPDatabase, IDBPObjectStore, StoreNames, unwrap } from 'idb';
import { MoodEntry } from '@features/moods/data/mood.models';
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
}

const DB_NAME = 'my_mood';
const DB_VERSION = 6;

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

        // v5/v6: backfill sync metadata on all pre-existing records. v6 re-runs
        // the repair because the original v5 migration did not actually write
        // to records (it used raw cursor callbacks on idb's wrapped transaction).
        if (oldVersion > 0 && oldVersion < 6) {
          backfillSyncMetadata(unwrap(transaction) as IDBTransaction);
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Adds `updatedAt` and `isDeleted` to every existing record missing valid
 * metadata. Mood entries use their original `loggedAt` (falling back to day
 * timestamp), so pre-sync history keeps a meaningful modification time; other
 * stores use the migration time.
 *
 * Must receive the native IDBTransaction (via `unwrap`), because idb's wrapped
 * store turns `openCursor()` into a Promise instead of an IDBRequest.
 */
function backfillSyncMetadata(tx: IDBTransaction): void {
  const now = Date.now();
  for (const storeName of SYNC_STORE_NAMES) {
    const store = tx.objectStore(storeName);
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;

      const value = cursor.value as { loggedAt?: unknown; timestamp?: unknown };
      const fallback =
        storeName === 'moods'
          ? typeof value.loggedAt === 'number'
            ? value.loggedAt
            : typeof value.timestamp === 'number'
              ? value.timestamp
              : now
          : now;
      const update = cursor.update(normalizeSyncMeta(cursor.value as object, now, fallback));
      update.onsuccess = () => cursor.continue();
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
