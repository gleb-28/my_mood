import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { MoodEntry } from './mood.model';

// Define the schema for TypeScript safety
interface MoodDBSchema extends DBSchema {
  moods: {
    key: string; // The entry ID
    value: MoodEntry;
    indexes: { 
      'by-timestamp': number; 
    };
  };
}

// Initialize the database. This returns a promise that resolves to the DB instance.
export function initDB(): Promise<IDBPDatabase<MoodDBSchema>> {
  return openDB<MoodDBSchema>('mood-tracker-db', 1, {
    upgrade(db) {
      // Create the object store
      const store = db.createObjectStore('moods', { keyPath: 'id' });
      // Create an index on timestamp for fast sorting and date querying
      store.createIndex('by-timestamp', 'timestamp');
    },
  });
}