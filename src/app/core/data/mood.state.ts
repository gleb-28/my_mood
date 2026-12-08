import { Injectable, computed, inject, signal } from '@angular/core';
import { MoodRepositoryProvider } from './mood.repository';
import { MoodEntry } from './mood.model';

@Injectable({ providedIn: 'root' })
export class MoodState {
  private repo = inject(MoodRepositoryProvider);

  // --- Core State Signals ---
  private _entries = signal<MoodEntry[]>([]);
  private _isLoading = signal(false);
  private _error = signal<string | null>(null);

  // --- Public Readonly Signals (for the UI to consume) ---
  readonly entries = this._entries.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly error = this._error.asReadonly();
  
  // --- Computed Signals (Derived state) ---
  // Instantly calculates if we have logged a mood today without needing a separate DB call
  readonly todayEntry = computed(() => {
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return this._entries().find(e => e.timestamp >= startOfDay);
  });

  // --- Actions ---
  
  async load() {
    this._isLoading.set(true);
    this._error.set(null);
    try {
      const data = await this.repo.getAll();
      this._entries.set(data);
    } catch (e) {
      this._error.set('Failed to load moods. Please try again.');
    } finally {
      this._isLoading.set(false);
    }
  }

  async logMood(score: 1 | 2 | 3 | 4 | 5, note?: string) {
    const entry: MoodEntry = {
      id: crypto.randomUUID(), // Native browser UUID generation
      timestamp: Date.now(),
      score,
      note
    };
    
    // Optimistic UI: Update the signal immediately so the UI feels instant
    this._entries.update(current => [entry, ...current]);
    
    // Then save to the database
    try {
      await this.repo.add(entry);
    } catch (e) {
      // If it fails, revert the optimistic update
      this._entries.update(current => current.filter(e => e.id !== entry.id));
      this._error.set('Failed to save mood.');
    }
  }

  async deleteMood(id: string) {
    // Optimistic UI: Remove immediately
    this._entries.update(current => current.filter(e => e.id !== id));
    
    try {
      await this.repo.delete(id);
    } catch (e) {
      this._error.set('Failed to delete mood.');
      // Optional: Reload from DB here to revert if needed
    }
  }
}