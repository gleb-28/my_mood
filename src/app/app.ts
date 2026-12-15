import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MoodState } from './features/moods/data/mood.state';
import { AppSettingsState } from './features/settings/data/app-settings.state';
import { ScaleMetricsState } from './features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from './features/check-ins/data/check-in.state';
import { TagsState } from './features/tags/data/tag.state';
import { BottomNavComponent } from './shared/components/botom-nav/bottom-nav.component';
import { PwaUpdateService } from './core/services/pwa-update.service';
import { PwaUpdateBannerComponent } from './shared/components/pwa-update-banner/pwa-update-banner.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BottomNavComponent, PwaUpdateBannerComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected pwaUpdate = inject(PwaUpdateService);
  private settingsState = inject(AppSettingsState);
  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);

  ngOnInit() {
    // Load persisted state from IndexedDB when the app starts
    this.settingsState.load();
    this.moodState.load();
    this.scaleMetricsState.load();
    this.checkInsState.load();
    this.tagsState.load();
    this.pwaUpdate.init();
  }
}
