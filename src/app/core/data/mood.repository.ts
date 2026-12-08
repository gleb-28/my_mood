import { Injectable, inject } from '@angular/core';
import { MoodEntry } from './mood.model';
import { LocalMoodRepository } from './local-mood.repository';

export abstract class MoodRepository {
  abstract getAll(): Promise<MoodEntry[]>;
  abstract add(entry: MoodEntry): Promise<void>;
  abstract update(entry: MoodEntry): Promise<void>; // New method
  abstract delete(id: string): Promise<void>;
  abstract getToday(): Promise<MoodEntry | undefined>;
}

@Injectable({ providedIn: 'root' })
export class MoodRepositoryProvider {
  private repo = inject(LocalMoodRepository);

  getAll() {
    return this.repo.getAll();
  }
  add(entry: MoodEntry) {
    return this.repo.add(entry);
  }
  update(entry: MoodEntry) {
    return this.repo.update(entry);
  } // New method
  delete(id: string) {
    return this.repo.delete(id);
  }
  getToday() {
    return this.repo.getToday();
  }
}
