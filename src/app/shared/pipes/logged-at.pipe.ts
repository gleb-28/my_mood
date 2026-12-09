import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'loggedAt', standalone: true })
export class LoggedAtPipe implements PipeTransform {
  transform(entry: { timestamp: number; loggedAt?: number }): string {
    if (!entry) return '';

    const logged = entry.loggedAt ?? entry.timestamp;
    const loggedDate = new Date(logged);
    const entryDate = new Date(entry.timestamp);

    const sameDay = loggedDate.toDateString() === entryDate.toDateString();

    if (sameDay) {
      // Just time: "14:30"
      return loggedDate.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      });
    }

    // Full date + time: "Dec 8 · 14:30"
    const dateStr = loggedDate.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    const timeStr = loggedDate.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${dateStr} · ${timeStr}`;
  }
}
