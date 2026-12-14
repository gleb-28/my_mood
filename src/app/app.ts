import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MoodState } from './features/moods/data/mood.state';
import { AppSettingsState } from './features/app-settings/data/app-settings.state';
import { ScaleMetricsState } from './features/metrics/data/scale-metrics.state';
import { CheckInsState } from './features/check-ins/data/check-in.state';
import { TagsState } from './features/tags/data/tag.state';
import { BottomNavComponent } from './shared/components/botom-nav/bottom-nav.component';
import { PwaUpdateService } from './core/services/pwa-update.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BottomNavComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private moodState = inject(MoodState);
  private settingsState = inject(AppSettingsState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);

  // Injecting it here automatically runs the constructor and starts listening
  constructor(private pwaUpdate: PwaUpdateService) {}

  ngOnInit() {
    // Load persisted state from IndexedDB when the app starts
    this.moodState.load();
    this.settingsState.load();
    this.scaleMetricsState.load();
    this.checkInsState.load();
    this.tagsState.load();
  }
}
