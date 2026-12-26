import {
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { HistoryState } from './data/history.state';
import {
  SegmentedToggleComponent,
  SegmentedToggleOption,
} from '@shared/ui/segmented-toggle/segmented-toggle.component';
import { HistoryRange } from './data/history.models';
import { DayEntryModalComponent } from '@features/moods/day-entry-modal/day-entry-modal.component';
import { PeriodNavComponent } from './components/period-nav/period-nav.component';
import { PeriodPickerComponent } from './components/period-picker/period-picker.component';
import {
  currentPeriodDate,
  formatPeriodParam,
  historyPeriodLink,
} from './data/history-route.utils';

/**
 * History page shell: subpage toggle (week / month / year as router links), period
 * navigation and a `<router-outlet>` for the active lazy-loaded subpage.
 *
 * The nav bar is "smart sticky": it stays at the top, hides when scrolling down,
 * and reappears when scrolling up. Shadow is shown only when scrolled away from top.
 */
@Component({
  selector: 'app-history',
  standalone: true,
  imports: [
    RouterOutlet,
    DayEntryModalComponent,
    SegmentedToggleComponent,
    PeriodNavComponent,
    PeriodPickerComponent,
  ],
  templateUrl: './history.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './history.component.scss',
})
export class HistoryComponent {
  protected history = inject(HistoryState);
  private destroyRef = inject(DestroyRef);
  private document = inject(DOCUMENT);
  private router = inject(Router);

  protected range = this.history.range;
  protected isCurrentPeriod = this.history.isCurrentPeriod;
  protected rangeLabel = this.history.rangeLabel;
  protected selectedDay = this.history.selectedDay;
  protected availablePeriods = this.history.availablePeriods;
  protected selectedPeriodKey = computed(() =>
    formatPeriodParam(this.range(), this.history.currentMonth()),
  );

  /** Whether the scrollable period picker is open. */
  protected periodPickerOpen = signal(false);

  /** Smart-sticky visibility: hidden on scroll down, shown on scroll up. */
  protected navHidden = signal(false);
  /** True when the page is scrolled away from the top (used for shadow). */
  protected navStuck = signal(false);
  private lastScrollY = 0;
  private scrollAccum = 0;
  /** Scroll events before this timestamp are browser-driven, not user-driven. */
  private ignoreScrollUntil = 0;
  private scrollSettleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // The app scrolls inside `.content-area` (see app.scss), not the window.
    // Scroll events don't bubble, so listen in capture phase on the injected document.
    const onScroll = (event: Event): void => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (!target.classList.contains('content-area')) return;
        this.handleScroll(target.scrollTop);
        return;
      }
      // Fallback for document scrolling.
      if (target === this.document) {
        const view = this.document.defaultView;
        this.handleScroll(view?.scrollY ?? this.document.documentElement.scrollTop ?? 0);
      }
    };

    // Initialize from current position so we don't hide/show incorrectly on revisit.
    this.resetScrollTracking(false);

    this.document.addEventListener('scroll', onScroll, { capture: true, passive: true });

    // Changing the viewed period (e.g. switching month from the nav) changes the content
    // height. The browser then clamps / anchors `.content-area` and fires scroll events
    // that look like a deliberate scroll down, which used to hide the nav mid-view.
    // Treat a period change as a fresh start: show the nav and ignore the resulting
    // scroll adjustments until the new view (and its view transition) has settled.
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.periodPickerOpen.set(false);
        this.resetScrollTracking();
      });

    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('scroll', onScroll, true);
      if (this.scrollSettleTimer !== null) clearTimeout(this.scrollSettleTimer);
    });
  }

  /**
   * Toggle options; each links to the *current* period of that range, so pressing
   * week / month / year always lands on today's week, month or year.
   */
  protected rangeOptions = computed<SegmentedToggleOption<HistoryRange>[]>(() =>
    this.history.ranges.map((r) => ({
      ...r,
      link: historyPeriodLink(r.id, currentPeriodDate(r.id)),
    })),
  );

  protected prevPeriod = () => this.history.prevPeriod();
  protected nextPeriod = () => this.history.nextPeriod();
  protected openPeriodPicker = () => this.periodPickerOpen.set(true);
  protected closePeriodPicker = () => this.periodPickerOpen.set(false);
  protected selectPeriod = (date: Date) => {
    this.periodPickerOpen.set(false);
    this.history.goToPeriod(date);
  };
  protected getEntryForDate = (date: Date) => this.history.getEntryForDate(date);
  protected closeDayModal = () => this.history.closeDayModal();

  private getScrollTop(): number {
    const container = this.document.querySelector<HTMLElement>('.content-area');
    if (container) return container.scrollTop;
    const view = this.document.defaultView;
    return view?.scrollY ?? this.document.documentElement.scrollTop ?? 0;
  }

  /**
   * Re-reads the scroll position and clears the direction history. On a period change we
   * also keep the nav visible and briefly ignore scroll events, since content height
   * changes (and the view transition) can move the scroll container without user intent.
   */
  private resetScrollTracking(suppress = true): void {
    this.lastScrollY = this.getScrollTop();
    this.scrollAccum = 0;
    this.navStuck.set(this.lastScrollY > 16);
    this.navHidden.set(false);

    if (!suppress) return;

    this.ignoreScrollUntil = performance.now() + 400;
    if (this.scrollSettleTimer !== null) clearTimeout(this.scrollSettleTimer);
    this.scrollSettleTimer = setTimeout(() => {
      // Re-read once the new view has settled so the next real scroll starts fresh.
      this.lastScrollY = this.getScrollTop();
      this.scrollSettleTimer = null;
    }, 400);
  }

  private handleScroll(currentY: number): void {
    const delta = currentY - this.lastScrollY;
    this.lastScrollY = currentY;

    // Keep the baseline fresh while ignoring browser-driven scrolls; otherwise the first
    // real scroll after a period change would look like one huge downward jump.
    if (performance.now() < this.ignoreScrollUntil) {
      this.scrollAccum = 0;
      if (currentY <= 16 && this.navStuck()) this.navStuck.set(false);
      return;
    }

    // Always show near the top.
    if (currentY <= 16) {
      if (this.navHidden()) this.navHidden.set(false);
      if (this.navStuck()) this.navStuck.set(false);
      this.scrollAccum = 0;
      return;
    }

    if (!this.navStuck() && currentY > 24) this.navStuck.set(true);

    // Ignore jitter.
    if (Math.abs(delta) < 2) return;

    // Reset accumulation when direction changes.
    if ((delta > 0 && this.scrollAccum < 0) || (delta < 0 && this.scrollAccum > 0)) {
      this.scrollAccum = 0;
    }
    this.scrollAccum += delta;

    if (!this.navHidden()) {
      // Hide on sustained downward scroll, only after passing the nav area.
      if (this.scrollAccum > 24 && currentY > 160) {
        this.navHidden.set(true);
        this.scrollAccum = 0;
      }
      return;
    }

    // Show on sustained upward scroll.
    if (this.scrollAccum < -18) {
      this.navHidden.set(false);
      this.scrollAccum = 0;
    }
  }
}
