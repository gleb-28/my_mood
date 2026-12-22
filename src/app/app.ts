import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BottomNavComponent } from '@shared/ui/bottom-nav/bottom-nav.component';
import { PwaUpdateService } from '@core/services/pwa-update.service';
import { PwaUpdateBannerComponent } from '@shared/ui/pwa-update-banner/pwa-update-banner.component';
import { PageLoaderComponent } from '@shared/ui/page-loader/page-loader.component';
import { AppLoadingService } from '@core/services/app-loading.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BottomNavComponent, PwaUpdateBannerComponent, PageLoaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected pwaUpdate = inject(PwaUpdateService);
  protected appLoading = inject(AppLoadingService);

  ngOnInit() {
    this.appLoading.initialize();
    this.pwaUpdate.init();
  }
}
