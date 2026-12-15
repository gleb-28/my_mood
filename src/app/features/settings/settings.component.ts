import { Component, inject, signal } from '@angular/core';
import { MoodState } from '../moods/data/mood.state';
import { MoodEntry } from '../moods/data/mood.models';
import { ManageMetricsComponent } from './manage-metrics/manage-metrics.component';
import { ManageCheckInsComponent } from './manage-check-ins/manage-check-ins.component';
import { AppSettingsState } from '../app-settings/data/app-settings.state';
import { ManageTagsComponent } from './manage-tags/manage-tags.component';
import { DialogService } from '../../shared/services/dialog.service';

interface ExportData {
  version: number;
  exportedAt: number;
  entries: MoodEntry[];
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [ManageMetricsComponent, ManageCheckInsComponent, ManageTagsComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private moodState = inject(MoodState);
  protected settingsState = inject(AppSettingsState);
  private dialogService = inject(DialogService);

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

      this.showFeedback('data exported successfully!', 'success');
    } catch (error) {
      this.showFeedback('failed to export data', 'error');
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

      const confirmed = await this.dialogService.confirm({
        title: 'import entries?',
        message: `import ${data.entries.length} mood entries? this will replace all existing data.`,
        confirmText: 'delete',
        isDanger: true,
      });

      // Confirm before importing
      if (!confirmed) {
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

      this.showFeedback(`imported ${data.entries.length} entries successfully!`, 'success');
    } catch (error) {
      this.showFeedback('failed to import data. invalid file format.', 'error');
    }

    input.value = '';
  }

  async clearData() {
    const count = this.moodState.entries().length;

    if (
      !confirm(`are you sure you want to delete all ${count} mood entries? this cannot be undone.`)
    ) {
      return;
    }

    // Double confirmation for destructive action
    if (!confirm('this is your last chance. all data will be permanently deleted. continue?')) {
      return;
    }

    try {
      const entries = [...this.moodState.entries()];
      for (const entry of entries) {
        await this.moodState.deleteMood(entry.id);
      }

      this.showFeedback('all data cleared successfully', 'success');
    } catch (error) {
      this.showFeedback('failed to clear data', 'error');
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
