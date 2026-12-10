import { Injectable, inject, OnDestroy } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { interval, Subscription } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class PwaUpdateService implements OnDestroy {
  private swUpdate = inject(SwUpdate);
  private sub?: Subscription;

  constructor() {
    if (this.swUpdate.isEnabled) {
      // 1. Check for updates immediately when the app loads
      this.swUpdate.checkForUpdate();

      // 2. Check for updates every 2 minutes (120,000 ms)
      this.sub = interval(120000).subscribe(() => {
        this.swUpdate.checkForUpdate();
      });

      // 3. Listen for the update to be ready
      this.swUpdate.versionUpdates.subscribe((event) => {
        if (event.type === 'VERSION_READY') {
          const shouldUpdate = confirm('a new version of the app is available. reload to update?');

          if (shouldUpdate) {
            window.location.reload();
          }
        }
      });
    }
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }
}
