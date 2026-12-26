import { Component, ChangeDetectionStrategy } from '@angular/core';

/**
 * Simple full-page loading indicator: three pulsing accent dots + "loading..." label.
 * Purely presentational; show/hide it from the parent.
 */
@Component({
  selector: 'app-page-loader',
  standalone: true,
  template: `
    <div class="page-loader" role="status" aria-live="polite" aria-label="Loading">
      <div class="page-loader-dots" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
    }

    .page-loader {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      color: var(--text-secondary);
      font-size: 0.85rem;
      letter-spacing: 0.3px;
    }

    .page-loader-dots {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }

    .page-loader-dots span {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent);
      opacity: 0.4;
      transform: scale(0.65);
      animation: page-loader-pulse 0.9s ease-in-out infinite;
    }

    .page-loader-dots span:nth-child(2) {
      animation-delay: 0.15s;
    }

    .page-loader-dots span:nth-child(3) {
      animation-delay: 0.3s;
    }

    @keyframes page-loader-pulse {
      0%,
      80%,
      100% {
        opacity: 0.4;
        transform: scale(0.65);
      }
      40% {
        opacity: 1;
        transform: scale(1);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .page-loader-dots span {
        animation: none;
        opacity: 0.8;
        transform: none;
      }
    }
  `,
})
export class PageLoaderComponent {}
