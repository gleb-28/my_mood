import { DOCUMENT } from '@angular/common';
import { Injectable, OnDestroy, inject } from '@angular/core';
import { DEFAULT_NOTIFICATION_DURATION, EXIT_ANIMATION_MS } from './notification.constants';

export type NotificationType = 'success' | 'error' | 'info';

/**
 * App-wide transient toast notifications.
 * Components call `notify.success(...)`, `notify.error(...)`, `notify.info(...)`.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private container: HTMLElement | null = null;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  success(message: string, duration = DEFAULT_NOTIFICATION_DURATION): void {
    this.open(message, 'success', duration);
  }

  error(message: string, duration = DEFAULT_NOTIFICATION_DURATION): void {
    this.open(message, 'error', duration);
  }

  info(message: string, duration = DEFAULT_NOTIFICATION_DURATION): void {
    this.open(message, 'info', duration);
  }

  ngOnDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.container?.remove();
    this.container = null;
  }

  private open(message: string, type: NotificationType, duration: number): void {
    const container = this.ensureContainer();
    const toast = this.document.createElement('div');
    toast.className = `g-toast g-toast-${type}`;
    toast.textContent = message;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    container.appendChild(toast);

    this.schedule(
      () => {
        toast.classList.add('g-toast-leaving');
        this.schedule(() => {
          toast.remove();
          if (container.childElementCount === 0) {
            container.remove();
            if (this.container === container) this.container = null;
          }
        }, EXIT_ANIMATION_MS);
      },
      Math.max(0, duration),
    );
  }

  private ensureContainer(): HTMLElement {
    if (this.container?.isConnected) return this.container;
    const container = this.document.createElement('div');
    container.className = 'g-toast-container';
    this.document.body.appendChild(container);
    this.container = container;
    return container;
  }

  private schedule(callback: () => void, delay: number): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      callback();
    }, delay);
    this.timers.add(timer);
  }
}
