import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BottomNavComponent } from '@shared/ui/bottom-nav/bottom-nav.component';
import { PageLoaderComponent } from '@shared/ui/page-loader/page-loader.component';
import { AppLoadingService } from '@core/services/app-loading.service';

/**
 * Authenticated app shell, lazily loaded only after `authGuard` passes so
 * feature data/services and chunks are never fetched before login.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, BottomNavComponent, PageLoaderComponent],
  templateUrl: './app-shell.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent {
  protected appLoading = inject(AppLoadingService);

  ngOnInit(): void {
    this.appLoading.initialize();
  }
}
