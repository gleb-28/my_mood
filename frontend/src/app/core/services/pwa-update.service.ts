import { Injectable, inject, signal, DestroyRef } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { SwUpdate } from '@angular/service-worker';
import { interval } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { APP_VERSION } from '@core/app-version';
import { LocalStorageService } from '@core/services/local-storage.service';
import { NotificationService } from '@core/services/notification.service';

const PENDING_UPDATE_KEY = 'my_mood_pwa_update_pending';
const LAST_SEEN_VERSION_KEY = 'my_mood_last_seen_version';
const UPDATE_TOAST_DURATION_MS = 3000;

@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  private swUpdate = inject(SwUpdate);
  private destroyRef = inject(DestroyRef);
  private document = inject(DOCUMENT);
  private storage = inject(LocalStorageService);
  private notify = inject(NotificationService);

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
    this.notifyIfUpdated();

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
      // Surface the update toast after the reload into the new app version.
      this.storage.setString(PENDING_UPDATE_KEY, '1');
      this.document.location.reload();
    });
  }

  /**
   * Shows a toast once after the app has switched to a new version. The pending
   * marker covers updates activated from the banner; the last-seen version also
   * catches updates activated by a reload/new service worker without the banner.
   */
  private notifyIfUpdated(): void {
    const pendingUpdate = this.storage.getString(PENDING_UPDATE_KEY) === '1';
    const lastSeenVersion = this.storage.getString(LAST_SEEN_VERSION_KEY);
    this.storage.remove(PENDING_UPDATE_KEY);
    this.storage.setString(LAST_SEEN_VERSION_KEY, APP_VERSION);

    const versionChanged = lastSeenVersion !== null && lastSeenVersion !== APP_VERSION;
    const upgradedFromUnversionedBuild = lastSeenVersion === null && this.hasUpdateReloadSignal();
    if (pendingUpdate || versionChanged || upgradedFromUnversionedBuild) {
      this.notify.success(`updated to version ${APP_VERSION}`, UPDATE_TOAST_DURATION_MS);
    }
  }

  /**
   * Versions before version tracking relied on the service worker and update
   * reload, so an existing controller or a reload navigation signals an update
   * from one of those builds rather than a fresh install.
   */
  private hasUpdateReloadSignal(): boolean {
    const view = this.document.defaultView;
    if (view?.navigator.serviceWorker?.controller) return true;
    const navigation = view?.performance?.getEntriesByType?.('navigation')?.[0] as
      PerformanceNavigationTiming | undefined;
    return navigation?.type === 'reload';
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
