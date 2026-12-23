import { Injectable, inject, signal, DestroyRef } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { SwUpdate } from '@angular/service-worker';
import { interval } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  private swUpdate = inject(SwUpdate);
  private destroyRef = inject(DestroyRef);
  private document = inject(DOCUMENT);

  readonly updateAvailable = signal(false);

  private UPDATE_CHECK_TIMEOUT = 2 * 60 * 1000; // every 2 minutes

  private pendingUpdate = false;
  private reshowTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearReshowTimer();
    });
  }

  init() {
    if (!this.swUpdate.isEnabled) return;

    interval(this.UPDATE_CHECK_TIMEOUT)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.swUpdate.checkForUpdate().catch(() => {
          // silently ignore network errors
        });
      });

    // Check once on startup
    this.swUpdate.checkForUpdate().catch(() => {});

    // Listen for the "new version ready" event — auto-unsubscribes on app destroy
    this.swUpdate.versionUpdates.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.pendingUpdate = true;
        this.updateAvailable.set(true);
      }
    });
  }

  applyUpdate() {
    this.clearReshowTimer();
    this.pendingUpdate = false;
    this.updateAvailable.set(false);
    this.swUpdate.activateUpdate().then(() => {
      this.document.location.reload();
    });
  }

  dismiss() {
    this.updateAvailable.set(false);
    this.scheduleReshow();
  }

  private scheduleReshow() {
    this.clearReshowTimer();
    this.reshowTimer = setTimeout(() => {
      if (this.pendingUpdate) {
        this.updateAvailable.set(true);
      }
    }, this.UPDATE_CHECK_TIMEOUT);
  }

  private clearReshowTimer() {
    if (this.reshowTimer !== null) {
      clearTimeout(this.reshowTimer);
      this.reshowTimer = null;
    }
  }
}
