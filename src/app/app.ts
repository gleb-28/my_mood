import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MoodState } from './core/data/mood.state';
import { BottomNavComponent } from './shared/components/botom-nav/bottom-nav.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BottomNavComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private moodState = inject(MoodState);

  ngOnInit() {
    // Load data from IndexedDB when the app starts
    this.moodState.load();
  }
}
