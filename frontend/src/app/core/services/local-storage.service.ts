import { Injectable } from '@angular/core';

/**
 * Thin wrapper around `localStorage` that centralises storage access and handles
 * JSON (de)serialisation + error handling for UI-only persisted state.
 *
 * Feature-specific keys (e.g. expanded panels) live with their feature; this
 * service only knows about strings and JSON values.
 */
@Injectable({ providedIn: 'root' })
export class LocalStorageService {
  /** Returns the raw string stored under `key`, or `null` if absent. */
  getString(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /** Stores a raw string under `key`. */
  setString(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore write failures (e.g. storage full / disabled).
    }
  }

  /** Returns the JSON value stored under `key`, falling back to `fallback`. */
  getJSON<T>(key: string, fallback: T): T {
    const raw = this.getString(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  /** Serialises `value` to JSON and stores it under `key`. */
  setJSON<T>(key: string, value: T): void {
    this.setString(key, JSON.stringify(value));
  }

  /** Removes the value stored under `key`. */
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore.
    }
  }
}
