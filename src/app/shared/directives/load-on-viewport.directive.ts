import { Directive, ElementRef, OnDestroy, OnInit, inject, input, output } from '@angular/core';

/**
 * Reusable "load more when the host scrolls into view" directive.
 *
 * Emits `loadOnViewport` whenever the host is intersecting the viewport. After each
 * emit it re-arms on the next frame, so if the host stays visible (e.g. the parent
 * appended a small page and the sentinel is still on screen) it emits again; if the
 * parent pushed it off-screen, it waits for the next scroll.
 *
 * The observer's default root is the browser viewport, which IntersectionObserver
 * clips through scrollable ancestors — so with the app's `.content-area`
 * (`overflow-y: auto`) scroller the host only counts as visible when it's actually
 * visible inside that scroller.
 *
 * Usage:
 *   <div appLoadOnViewport (loadOnViewport)="loadMore()"></div>
 *   <div appLoadOnViewport loadOnViewportRootMargin="400px 0px" (loadOnViewport)="loadMore()"></div>
 */
@Directive({
  selector: '[appLoadOnViewport]',
  standalone: true,
})
export class LoadOnViewportDirective implements OnInit, OnDestroy {
  /** Preload distance around the viewport, e.g. `'200px 0px'`. Default `'200px 0px'`. */
  readonly loadOnViewportRootMargin = input('200px 0px');

  /** Emitted whenever the host enters (or remains in) the viewport. */
  readonly loadOnViewport = output<void>();

  private el = inject(ElementRef<HTMLElement>);
  private observer?: IntersectionObserver;
  private rafId = 0;

  ngOnInit(): void {
    if (typeof IntersectionObserver === 'undefined') return;

    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        this.loadOnViewport.emit();
        this.rearm();
      },
      { rootMargin: this.loadOnViewportRootMargin() },
    );
    this.observer.observe(this.el.nativeElement);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.rafId);
    this.observer?.disconnect();
    this.observer = undefined;
  }

  /**
   * Re-observes on the next frame so a fresh intersection callback fires after the
   * parent reacted to the emit: if the host is still visible the next page loads too,
   * if it moved out of view it waits for the user to scroll it back in.
   */
  private rearm(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      if (!this.observer) return;
      const host = this.el.nativeElement;
      this.observer.unobserve(host);
      this.observer.observe(host);
    });
  }
}
