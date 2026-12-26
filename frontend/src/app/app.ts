import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaUpdateService } from '@core/services/pwa-update.service';
import { PwaUpdateBannerComponent } from '@shared/ui/pwa-update-banner/pwa-update-banner.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, PwaUpdateBannerComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './app.html',
})
export class App {
  protected pwaUpdate = inject(PwaUpdateService);

  constructor() {
    this.pwaUpdate.init();
  }
}
