import { Component, inject } from '@angular/core';
import { MoodState } from '@features/moods/data/mood.state';
import { ManageScaleMetricsComponent } from '@features/scale-metrics/manage-scale-metrics/manage-scale-metrics.component';
import { ManageCheckInsComponent } from '@features/check-ins/manage-check-ins/manage-check-ins.component';
import { AppSettingsState } from './data/app-settings.state';
import { ManageTagsComponent } from '@features/tags/manage-tags/manage-tags.component';
import { DialogService } from '@shared/services/dialog.service';
import { NotificationService } from '@core/services/notification.service';
import { BackupService } from './data/backup.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [ManageScaleMetricsComponent, ManageCheckInsComponent, ManageTagsComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private moodState = inject(MoodState);
  private backupService = inject(BackupService);
  protected settingsState = inject(AppSettingsState);
  private dialogService = inject(DialogService);
  private notify = inject(NotificationService);

  protected entryCount = this.moodState.entries().length;

  exportData() {
    try {
      this.backupService.exportToFile();
      this.notify.success('backup exported successfully!');
    } catch {
      this.notify.error('failed to export backup');
    }
  }

  exportCsv() {
    try {
      this.backupService.exportCsvToFile();
      this.notify.success('entries exported as csv!');
    } catch {
      this.notify.error('failed to export entries');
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

      const confirmed = await this.dialogService.confirm({
        title: 'import data?',
        message: `import ${this.backupService.describeImport(summary)}? ${summary.hasSettings ? 'this will replace all existing data.' : 'this will replace all existing mood entries.'}`,
        confirmText: 'import',
        isDanger: summary.hasSettings,
      });
      if (!confirmed) return;

      await this.backupService.importBackup(backup);

      this.notify.success(`imported ${summary.entries} entries successfully!`);
    } catch {
      this.notify.error('failed to import data. invalid file format.');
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
      this.notify.success('all data cleared successfully');
    } catch {
      this.notify.error('failed to clear data');
    }
  }
}
