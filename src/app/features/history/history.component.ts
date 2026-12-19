import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { HistoryState } from './data/history.state';
import {
  SegmentedToggleComponent,
  SegmentedToggleOption,
} from '@shared/ui/segmented-toggle/segmented-toggle.component';
import { HistoryRange } from './data/history.models';
import { DayEntryModalComponent } from '@features/moods/day-entry-modal/day-entry-modal.component';
import { PeriodNavComponent } from './components/period-nav/period-nav.component';
import { historyPeriodLink } from './data/history-route.utils';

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
  imports: [RouterOutlet, DayEntryModalComponent, SegmentedToggleComponent, PeriodNavComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
})
export class HistoryComponent {
  protected history = inject(HistoryState);
  private destroyRef = inject(DestroyRef);
  private document = inject(DOCUMENT);

  protected range = this.history.range;
  protected rangeLabel = this.history.rangeLabel;
  protected selectedDay = this.history.selectedDay;

  /** Smart-sticky visibility: hidden on scroll down, shown on scroll up. */
  protected navHidden = signal(false);
  /** True when the page is scrolled away from the top (used for shadow). */
  protected navStuck = signal(false);
  private lastScrollY = 0;
  private scrollAccum = 0;

  constructor() {
    // The app scrolls inside `.content-area` (see app.scss), not the window.
    // Scroll events don't bubble, so listen in capture phase on the injected document.
    const getScrollTop = (): number => {
      const container = this.document.querySelector<HTMLElement>('.content-area');
      if (container) return container.scrollTop;
      const view = this.document.defaultView;
      return view?.scrollY ?? this.document.documentElement.scrollTop ?? 0;
    };

    // Initialize from current position so we don't hide/show incorrectly on revisit.
    const initialY = getScrollTop();
    this.lastScrollY = initialY;
    this.navStuck.set(initialY > 16);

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

    this.document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    this.destroyRef.onDestroy(() =>
      this.document.removeEventListener('scroll', onScroll, true),
    );
  }

  /**
   * Toggle options; each links to the subpage for the current anchor date, so
   * switching ranges preserves the period being viewed (e.g. month 2026-05 -> year 2026).
   */
  protected rangeOptions = computed<SegmentedToggleOption<HistoryRange>[]>(() => {
    const anchor = this.history.currentMonth();
    return this.history.ranges.map((r) => ({ ...r, link: historyPeriodLink(r.id, anchor) }));
  });

  protected prevPeriod = () => this.history.prevPeriod();
  protected nextPeriod = () => this.history.nextPeriod();
  protected getEntryForDate = (date: Date) => this.history.getEntryForDate(date);
  protected closeDayModal = () => this.history.closeDayModal();

  private handleScroll(currentY: number): void {
    const delta = currentY - this.lastScrollY;
    this.lastScrollY = currentY;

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
