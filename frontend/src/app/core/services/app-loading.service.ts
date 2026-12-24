import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import { AppSettingsState } from '@features/settings/data/app-settings.state';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { SyncService } from '@core/services/sync.service';

const MIN_INITIAL_LOADER_MS = 300;
const MIN_ROUTE_PROGRESS_MS = 350;

/**
 * Owns app-level loading state:
 * - the initial full-page loader while IndexedDB data loads
 * - the top progress bar while route/lazy chunks load
 *
 * Both stay visible for a short minimum duration so fast loads still show
 * a calm, visible animation instead of a one-frame flash.
 */
@Injectable({ providedIn: 'root' })
export class AppLoadingService {
  private settingsState = inject(AppSettingsState);
  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);
  private syncService = inject(SyncService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly showPageLoader = signal(true);
  readonly routeLoading = signal(false);

  private initialized = false;
  /** True until the initial page loader finishes; route progress is muted then. */
  private initialPhaseActive = true;
  private initialShownAt = 0;
  private routeShownAt = 0;
  private initialHideTimer: ReturnType<typeof setTimeout> | undefined;
  private routeHideTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (this.initialPhaseActive) return;
      if (event instanceof NavigationStart) {
        this.startRouteLoading();
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.finishRouteLoading();
      }
    });

    this.destroyRef.onDestroy(() => {
      clearTimeout(this.initialHideTimer);
      clearTimeout(this.routeHideTimer);
    });
  }

  /** Starts loading persisted data and hides the initial loader once ready. */
  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.initialShownAt = performance.now();
    this.showPageLoader.set(true);

    Promise.all([
      this.settingsState.load(),
      this.moodState.load(),
      this.scaleMetricsState.load(),
      this.checkInsState.load(),
      this.tagsState.load(),
    ])
      .then(() => {
        // No-op when sync is disabled; otherwise reconciles in the background.
        void this.syncService.syncNow();
      })
      .finally(() => this.finishInitialLoading());
  }

  private finishInitialLoading(): void {
    const elapsed = performance.now() - this.initialShownAt;
    const remaining = Math.max(0, MIN_INITIAL_LOADER_MS - elapsed);
    clearTimeout(this.initialHideTimer);
    this.initialHideTimer = setTimeout(() => {
      this.initialPhaseActive = false;
      this.showPageLoader.set(false);
    }, remaining);
  }

  private startRouteLoading(): void {
    clearTimeout(this.routeHideTimer);
    if (!this.routeLoading()) {
      this.routeLoading.set(true);
      this.routeShownAt = performance.now();
    }
  }

  private finishRouteLoading(): void {
    const elapsed = performance.now() - this.routeShownAt;
    const remaining = Math.max(0, MIN_ROUTE_PROGRESS_MS - elapsed);
    clearTimeout(this.routeHideTimer);
    this.routeHideTimer = setTimeout(() => this.routeLoading.set(false), remaining);
  }
}
