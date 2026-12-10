import { Component, inject, signal } from '@angular/core';
import { MoodState } from '../../core/data/mood.state';
import { MoodEntry } from '../../core/data/mood.model';
import { ManageMetricsComponent } from './manage-metrics/manage-metrics.component';

interface ExportData {
  version: number;
  exportedAt: number;
  entries: MoodEntry[];
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [ManageMetricsComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private moodState = inject(MoodState);

  protected feedback = signal<string | null>(null);
  protected feedbackType = signal<'success' | 'error'>('success');

  protected entryCount = this.moodState.entries().length;

  async exportData() {
    try {
      const entries = this.moodState.entries();

      const exportData: ExportData = {
        version: 1,
        exportedAt: Date.now(),
        entries,
      };

      const json = JSON.stringify(exportData, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `my_mood-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.showFeedback('Data exported successfully!', 'success');
    } catch (error) {
      this.showFeedback('Failed to export data', 'error');
    }
  }

  async importData(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text) as ExportData;

      // Validate structure
      if (!data.version || !Array.isArray(data.entries)) {
        throw new Error('Invalid file format');
      }

      // Confirm before importing
      if (
        !confirm(`Import ${data.entries.length} mood entries? This will replace all existing data.`)
      ) {
        input.value = '';
        return;
      }

      // Clear existing data
      const existingEntries = [...this.moodState.entries()];
      for (const entry of existingEntries) {
        await this.moodState.deleteMood(entry.id);
      }

      // Import all entries at once (preserves original timestamps)
      await this.moodState.importEntries(data.entries);

      this.showFeedback(`Imported ${data.entries.length} entries successfully!`, 'success');
    } catch (error) {
      this.showFeedback('Failed to import data. Invalid file format.', 'error');
    }

    input.value = '';
  }

  async clearData() {
    const count = this.moodState.entries().length;

    if (
      !confirm(`Are you sure you want to delete all ${count} mood entries? This cannot be undone.`)
    ) {
      return;
    }

    // Double confirmation for destructive action
    if (!confirm('This is your last chance. All data will be permanently deleted. Continue?')) {
      return;
    }

    try {
      const entries = [...this.moodState.entries()];
      for (const entry of entries) {
        await this.moodState.deleteMood(entry.id);
      }

      this.showFeedback('All data cleared successfully', 'success');
    } catch (error) {
      this.showFeedback('Failed to clear data', 'error');
    }
  }

  private showFeedback(message: string, type: 'success' | 'error') {
    this.feedback.set(message);
    this.feedbackType.set(type);

    setTimeout(() => {
      this.feedback.set(null);
    }, 3000);
  }
}
