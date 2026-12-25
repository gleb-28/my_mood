import { Injectable, inject } from '@angular/core';
import { LocalStorageService } from '@core/services/local-storage.service';

const PENDING_CLEAR_KEY = 'my_mood_pending_clear_at';

/**
 * Persists a device-local "clear all" marker until the backend acknowledges it.
 *
 * Per-record tombstones can only remove records this device already knows
 * about. A clear marker also wipes older records that exist only on another
 * device or on the server, and makes the backend reject stale active writes
 * from devices that have not pulled the clear yet.
 */
@Injectable({ providedIn: 'root' })
export class SyncClearService {
  private storage = inject(LocalStorageService);

  /** Pending clear timestamp, or 0 when no local clear awaits sync. */
  getPendingAt(): number {
    const value = this.storage.getJSON<unknown>(PENDING_CLEAR_KEY, 0);
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  }

  /** Records a clear operation that must be sent on the next sync push. */
  markPending(clearedAt = Date.now()): number {
    const pending = Math.max(this.getPendingAt(), clearedAt);
    this.storage.setJSON(PENDING_CLEAR_KEY, pending);
    return pending;
  }

  /** Clears the pending marker after a push acknowledged `sentAt` (or newer). */
  clearPending(sentAt: number): void {
    if (this.getPendingAt() <= sentAt) {
      this.storage.remove(PENDING_CLEAR_KEY);
    }
  }
}
