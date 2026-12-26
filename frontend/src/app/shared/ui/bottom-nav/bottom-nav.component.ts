import { Component, DOCUMENT, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './bottom-nav.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './bottom-nav.component.scss',
})
export class BottomNavComponent {
  private document = inject(DOCUMENT);

  /** Jump back to the top of the scrollable page on every bottom-nav tap. */
  protected scrollToTop(): void {
    const container = this.document.querySelector<HTMLElement>('.content-area');
    if (container) {
      container.scrollTop = 0;
    } else {
      this.document.defaultView?.scrollTo(0, 0);
    }
  }
}
