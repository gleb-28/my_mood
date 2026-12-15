import { openDB, DBSchema, IDBPDatabase, IDBPObjectStore, StoreNames } from 'idb';
import { MoodEntry } from '../../features/moods/data/mood.models';
import { AppSettings, SETTINGS_ID } from '../../features/settings/data/app-settings.models';
import { ScaleMetric } from '../../features/scale-metrics/data/scale-metrics.models';
import { CheckIn } from '../../features/check-ins/data/check-in.models';
import { Tag, TagGroup } from '../../features/tags/data/tag.models';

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
const DB_VERSION = 4; // v4: checkInsSetting -> checkIns

// Previous database name, migrated into DB_NAME on first run.
const LEGACY_DB_NAME = 'mood-tracker-db';
const LEGACY_DB_MIGRATION_FLAG = 'my_mood_legacy_db_migrated';

// Legacy localStorage keys (old app stored settings here, not in IndexedDB).
const LEGACY_LS_MIGRATION_FLAG = 'my_mood_legacy_ls_migrated';
const LEGACY_LS_PREFIX = 'mood_tracker';
const LEGACY_LS_KEYS = {
  scaleMetrics: 'mood_tracker_metric_definitions',
  checkIns: 'mood_tracker_checkin_definitions',
  tags: 'mood_tracker_tags',
  tagGroups: 'mood_tracker_tag_groups',
  appSettings: 'mood_tracker_app_settings',
} as const;

let dbPromise: Promise<IDBPDatabase<MoodTrackerDBSchema>> | null = null;

/**
 * Returns the shared, lazily-initialized database connection.
 * Every repository goes through this so there is a single connection.
 */
export function getDB(): Promise<IDBPDatabase<MoodTrackerDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<MoodTrackerDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        // Moods store (v1)
        if (oldVersion < 1) {
          const moodStore = db.createObjectStore('moods', { keyPath: 'id' });
          moodStore.createIndex('by-timestamp', 'timestamp');
        }

        // v2: settings + tags
        if (oldVersion < 2) {
          db.createObjectStore('appSettings', { keyPath: 'id' });

          const tagStore = db.createObjectStore('tags', { keyPath: 'id' });
          tagStore.createIndex('by-group', 'groupId');

          const groupStore = db.createObjectStore('tagGroups', { keyPath: 'id' });
          groupStore.createIndex('by-order', 'order');
        }

        // v3: renamed settings stores (metricDefinitions -> scaleMetrics,
        //     checkInDefinitions -> checkInsSetting)
        if (oldVersion < 3) {
          // The typed `db` only knows the current store names, so use the untyped
          // API to drop the legacy stores from older versions.
          const raw = db as unknown as IDBDatabase;
          if (raw.objectStoreNames.contains('metricDefinitions')) {
            raw.deleteObjectStore('metricDefinitions');
          }
          if (raw.objectStoreNames.contains('checkInDefinitions')) {
            raw.deleteObjectStore('checkInDefinitions');
          }
          if (!raw.objectStoreNames.contains('scaleMetrics')) {
            raw.createObjectStore('scaleMetrics', { keyPath: 'id' });
          }
          if (!raw.objectStoreNames.contains('checkInsSetting')) {
            raw.createObjectStore('checkInsSetting', { keyPath: 'id' });
          }
        }

        // v4: checkInsSetting -> checkIns
        if (oldVersion < 4) {
          const raw = db as unknown as IDBDatabase;
          if (raw.objectStoreNames.contains('checkInsSetting')) {
            raw.deleteObjectStore('checkInsSetting');
          }
          if (!raw.objectStoreNames.contains('checkIns')) {
            raw.createObjectStore('checkIns', { keyPath: 'id' });
          }
        }
      },
    }).then(async (db) => {
      await migrateLegacyDatabase(db);
      await migrateLegacyLocalStorage(db);
      return db;
    });
  }
  return dbPromise;
}

/**
 * One-time copy of data from the old `mood-tracker-db` database into the
 * renamed `my_mood` database. Runs only when the legacy DB exists and the
 * migration has not yet been recorded. The legacy DB is removed afterwards.
 */
async function migrateLegacyDatabase(db: IDBPDatabase<MoodTrackerDBSchema>): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  if (localStorage.getItem(LEGACY_DB_MIGRATION_FLAG) === 'true') return;

  const legacyExists = await databaseExists(LEGACY_DB_NAME);
  if (!legacyExists) {
    localStorage.setItem(LEGACY_DB_MIGRATION_FLAG, 'true');
    return;
  }

  const legacy = await openDB(LEGACY_DB_NAME);
  try {
    const storeNames = Array.from(legacy.objectStoreNames);

    if (storeNames.includes('moods')) {
      const entries = await legacy.getAll('moods');
      if (entries.length > 0) {
        const tx = db.transaction('moods', 'readwrite');
        for (const entry of entries) {
          await tx.objectStore('moods').put(normalizeLegacyEntry(entry));
        }
        await tx.done;
      }
    }

    if (storeNames.includes('appSettings')) {
      const all = await legacy.getAll('appSettings');
      const tx = db.transaction('appSettings', 'readwrite');
      for (const setting of all) await tx.objectStore('appSettings').put(setting);
      await tx.done;
    }

    if (storeNames.includes('tags')) {
      const all = await legacy.getAll('tags');
      const tx = db.transaction('tags', 'readwrite');
      for (const tag of all) await tx.objectStore('tags').put(tag);
      await tx.done;
    }

    if (storeNames.includes('tagGroups')) {
      const all = await legacy.getAll('tagGroups');
      const tx = db.transaction('tagGroups', 'readwrite');
      for (const group of all) await tx.objectStore('tagGroups').put(group);
      await tx.done;
    }

    // Old metric/check-in definitions become scale-metric/check-in settings.
    if (storeNames.includes('metricDefinitions')) {
      const all = await legacy.getAll('metricDefinitions');
      const tx = db.transaction('scaleMetrics', 'readwrite');
      for (const metric of all) await tx.objectStore('scaleMetrics').put(metric);
      await tx.done;
    }

    const legacyCheckInsStore = storeNames.includes('checkIns')
      ? 'checkIns'
      : storeNames.includes('checkInDefinitions')
        ? 'checkInDefinitions'
        : null;
    if (legacyCheckInsStore) {
      const all = await legacy.getAll(legacyCheckInsStore);
      const tx = db.transaction('checkIns', 'readwrite');
      for (const checkIn of all) await tx.objectStore('checkIns').put(checkIn);
      await tx.done;
    }

    localStorage.setItem(LEGACY_DB_MIGRATION_FLAG, 'true');
  } finally {
    legacy.close();
    // Remove the legacy DB now that its data has been copied.
    indexedDB.deleteDatabase(LEGACY_DB_NAME);
  }
}

/**
 * One-time copy of the settings the old app kept in localStorage (scale
 * metrics, check-ins, tags, tag groups and app settings) into IndexedDB.
 * The legacy localStorage keys are removed afterwards.
 */
async function migrateLegacyLocalStorage(db: IDBPDatabase<MoodTrackerDBSchema>): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  if (localStorage.getItem(LEGACY_LS_MIGRATION_FLAG) === 'true') {
    // Already migrated, but make sure no stale legacy keys were left behind.
    purgeLegacyLocalStorage();
    return;
  }

  const readArray = <T>(key: string): T[] => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  };

  const scaleMetrics = readArray<ScaleMetric>(LEGACY_LS_KEYS.scaleMetrics);
  const checkIns = readArray<CheckIn>(LEGACY_LS_KEYS.checkIns);
  const tags = readArray<Tag>(LEGACY_LS_KEYS.tags);
  const tagGroups = readArray<TagGroup>(LEGACY_LS_KEYS.tagGroups);

  // Only write a store if the new DB doesn't already have data there.
  const isEmpty = async (store: 'scaleMetrics' | 'checkIns' | 'tags' | 'tagGroups') =>
    (await db.count(store)) === 0;

  if (scaleMetrics.length > 0 && (await isEmpty('scaleMetrics'))) {
    const tx = db.transaction('scaleMetrics', 'readwrite');
    for (const metric of scaleMetrics) await tx.objectStore('scaleMetrics').put(metric);
    await tx.done;
  }

  if (checkIns.length > 0 && (await isEmpty('checkIns'))) {
    const tx = db.transaction('checkIns', 'readwrite');
    for (const checkIn of checkIns) await tx.objectStore('checkIns').put(checkIn);
    await tx.done;
  }

  if (tags.length > 0 && (await isEmpty('tags'))) {
    const tx = db.transaction('tags', 'readwrite');
    for (const tag of tags) await tx.objectStore('tags').put(tag);
    await tx.done;
  }

  if (tagGroups.length > 0 && (await isEmpty('tagGroups'))) {
    const tx = db.transaction('tagGroups', 'readwrite');
    for (const group of tagGroups) await tx.objectStore('tagGroups').put(group);
    await tx.done;
  }

  // App settings were stored as `{ weekStartDay }` without an `id`.
  const rawAppSettings = localStorage.getItem(LEGACY_LS_KEYS.appSettings);
  if (rawAppSettings && (await db.get('appSettings', SETTINGS_ID)) === undefined) {
    try {
      const parsed = JSON.parse(rawAppSettings) as { weekStartDay?: 0 | 1 };
      if (parsed?.weekStartDay === 0 || parsed?.weekStartDay === 1) {
        await db.put('appSettings', { id: SETTINGS_ID, weekStartDay: parsed.weekStartDay });
      }
    } catch {
      // ignore malformed legacy settings
    }
  }

  // Clear every legacy key so the old app's localStorage is fully purged.
  purgeLegacyLocalStorage();
  localStorage.setItem(LEGACY_LS_MIGRATION_FLAG, 'true');
}

/** Removes all legacy `mood_tracker*` keys from localStorage. */
function purgeLegacyLocalStorage(): void {
  if (typeof localStorage === 'undefined') return;
  const staleKeys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(LEGACY_LS_PREFIX)) staleKeys.push(key);
  }
  for (const key of staleKeys) localStorage.removeItem(key);
}

/** Whether an IndexedDB database with the given name exists. */
async function databaseExists(name: string): Promise<boolean> {
  if (typeof indexedDB.databases === 'function') {
    const databases = await indexedDB.databases();
    return databases.some((d) => d.name === name);
  }
  // Fallback: try to open (without upgrading) and close it again.
  return new Promise((resolve) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => {
      request.result.close();
      resolve(true);
    };
    request.onerror = () => resolve(false);
  });
}

/**
 * Converts a legacy mood entry (which embedded metric/check-in objects) into the
 * current value-only shape.
 */
function normalizeLegacyEntry(entry: Record<string, unknown>): MoodEntry {
  const legacyMetrics = (entry['metrics'] as unknown[]) ?? [];
  const legacyCheckIns = (entry['checkIns'] as unknown[]) ?? [];

  const scaleMetrics = Array.isArray(entry['scaleMetrics'])
    ? (entry['scaleMetrics'] as MoodEntry['scaleMetrics'])
    : legacyMetrics.map((m) => {
        const metric = m as { definitionId?: string; id?: string; value: number };
        return { scaleMetricId: metric.definitionId ?? metric.id ?? '', value: metric.value };
      });

  const checkIns = legacyCheckIns.map((c) =>
    typeof c === 'string' ? c : ((c as { definitionId?: string; id?: string }).definitionId ?? ''),
  );

  return {
    ...(entry as unknown as MoodEntry),
    loggedAt: (entry['loggedAt'] as number) ?? (entry['timestamp'] as number),
    scaleMetrics,
    checkIns,
    tags: (entry['tags'] as string[]) ?? [],
  };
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
