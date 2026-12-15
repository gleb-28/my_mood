import { Component, inject, signal } from '@angular/core';
import { MoodState } from '../moods/data/mood.state';
import { ManageMetricsComponent } from './manage-metrics/manage-metrics.component';
import { ManageCheckInsComponent } from './manage-check-ins/manage-check-ins.component';
import { AppSettingsState } from '../app-settings/data/app-settings.state';
import { ManageTagsComponent } from './manage-tags/manage-tags.component';
import { DialogService } from '../../shared/services/dialog.service';
import { BackupService } from './data/backup.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [ManageMetricsComponent, ManageCheckInsComponent, ManageTagsComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private moodState = inject(MoodState);
  private backupService = inject(BackupService);
  protected settingsState = inject(AppSettingsState);
  private dialogService = inject(DialogService);

  protected feedback = signal<string | null>(null);
  protected feedbackType = signal<'success' | 'error'>('success');

  protected entryCount = this.moodState.entries().length;

  exportData() {
    try {
      this.backupService.exportToFile();
      this.showFeedback('data exported successfully!', 'success');
    } catch {
      this.showFeedback('failed to export data', 'error');
    }
  }

  async importData(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    try {
      const backup = await this.backupService.parseBackup(file);
      const summary = this.backupService.summarize(backup);

      const parts = [`${summary.entries} mood entries`];
      if (summary.hasSettings) {
        parts.push(`${summary.scaleMetrics} scale metrics`);
        parts.push(`${summary.checkIns} check-ins`);
        parts.push(`${summary.tags} tags in ${summary.tagGroups} groups`);
      }

      const confirmed = await this.dialogService.confirm({
        title: 'import data?',
        message: `import ${parts.join(', ')}? ${summary.hasSettings ? 'this will replace all existing data.' : 'this will replace all existing mood entries.'}`,
        confirmText: 'import',
        isDanger: summary.hasSettings,
      });
      if (!confirmed) return;

      await this.backupService.importBackup(backup);

      this.showFeedback(`imported ${summary.entries} entries successfully!`, 'success');
    } catch {
      this.showFeedback('failed to import data. invalid file format.', 'error');
    }
  }

  async clearData() {
    const count = this.moodState.entries().length;

    const confirmed = await this.dialogService.confirm({
      title: 'clear all data?',
      message: `delete all ${count} mood entries and reset all settings? this cannot be undone.`,
      confirmText: 'delete',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await this.backupService.clearAllData();
      this.showFeedback('all data cleared successfully', 'success');
    } catch {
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
