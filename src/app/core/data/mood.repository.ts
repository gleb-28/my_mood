import { Injectable, inject } from '@angular/core';
import { MoodEntry } from './mood.model';
import { LocalMoodRepository } from './local-mood.repository';

// Abstract class or Interface defining the contract.
// When we build the Go backend, we create HttpMoodRepository implementing this.
export abstract class MoodRepository {
  abstract getAll(): Promise<MoodEntry[]>;
  abstract add(entry: MoodEntry): Promise<void>;
  abstract delete(id: string): Promise<void>;
  abstract getToday(): Promise<MoodEntry | undefined>;
}

// We use a factory or simple injection to provide the Local version for V1.
@Injectable({ providedIn: 'root' })
export class MoodRepositoryProvider {
  // In V2, we can swap this to HttpMoodRepository based on environment config
  private repo = inject(LocalMoodRepository);

  getAll() { return this.repo.getAll(); }
  add(entry: MoodEntry) { return this.repo.add(entry); }
  delete(id: string) { return this.repo.delete(id); }
  getToday() { return this.repo.getToday(); }
}
