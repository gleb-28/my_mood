import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

export type NotificationType = 'success' | 'error' | 'info';

const DEFAULT_NOTIFICATION_DURATION = 1500;

/**
 * App-wide transient notifications, backed by Angular Material's snack bar.
 * Components call `notify.success(...)`, `notify.error(...)`, `notify.info(...)`.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private snackBar = inject(MatSnackBar);

  success(message: string, duration = DEFAULT_NOTIFICATION_DURATION): void {
    this.open(message, 'success', duration);
  }

  error(message: string, duration = DEFAULT_NOTIFICATION_DURATION): void {
    this.open(message, 'error', duration);
  }

  info(message: string, duration = DEFAULT_NOTIFICATION_DURATION): void {
    this.open(message, 'info', duration);
  }

  private open(message: string, type: NotificationType, duration: number): void {
    this.snackBar.open(message, undefined, {
      duration,
      horizontalPosition: 'center',
      verticalPosition: 'top',
      panelClass: ['g-notification', `g-notification-${type}`],
    });
  }
}
