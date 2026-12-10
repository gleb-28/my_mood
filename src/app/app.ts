import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MoodState } from './core/data/mood.state';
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

  // Injecting it here automatically runs the constructor and starts listening
  constructor(private pwaUpdate: PwaUpdateService) {}

  ngOnInit() {
    // Load data from IndexedDB when the app starts
    this.moodState.load();
  }
}
