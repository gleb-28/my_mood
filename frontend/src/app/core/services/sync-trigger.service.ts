import { Injectable, signal } from '@angular/core';

/**
 * Lightweight change notifier used to debounce sync pushes after local
 * repository writes, without feature repositories depending on SyncService
 * (which itself reloads feature states after applying remote records).
 */
@Injectable({ providedIn: 'root' })
export class SyncTriggerService {
  private _version = signal(0);

  readonly version = this._version.asReadonly();

  /** Signals that local persisted data changed and should be pushed soon. */
  notify(): void {
    this._version.update((version) => version + 1);
  }
}
