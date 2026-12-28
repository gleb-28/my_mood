import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { MoodState } from '@features/moods/data/mood.state';
import { ManageScaleMetricsComponent } from '@features/scale-metrics/manage-scale-metrics/manage-scale-metrics.component';
import { ManageCheckInsComponent } from '@features/check-ins/manage-check-ins/manage-check-ins.component';
import { AppSettingsState } from './data/app-settings.state';
import { ManageTagsComponent } from '@features/tags/manage-tags/manage-tags.component';
import { DialogService } from '@shared/services/dialog.service';
import { NotificationService } from '@core/services/notification.service';
import { AuthService } from '@core/services/auth.service';
import { BackupService } from './data/backup.service';
import { DEFAULT_SYNC_CONFIG, SyncService } from '@core/services/sync.service';
import {
  SegmentedToggleComponent,
  SegmentedToggleOption,
} from '@shared/ui/segmented-toggle/segmented-toggle.component';
import { ToggleComponent } from '@shared/ui/toggle/toggle.component';
import { environment } from '../../../environments/environment';
import { APP_VERSION } from '@core/app-version';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    ManageScaleMetricsComponent,
    ManageCheckInsComponent,
    ManageTagsComponent,
    SegmentedToggleComponent,
    ToggleComponent,
  ],
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private moodState = inject(MoodState);
  private backupService = inject(BackupService);
  protected settingsState = inject(AppSettingsState);
  protected sync = inject(SyncService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private dialogService = inject(DialogService);
  private notify = inject(NotificationService);

  protected readonly authEnabled = environment.authEnabled;
  protected readonly syncEnabled = environment.syncEnabled;
  protected readonly appVersion = APP_VERSION;
  protected entryCount = this.moodState.entries().length;

  protected readonly weekStartOptions: readonly SegmentedToggleOption<0 | 1>[] = [
    { id: 0, label: 'sunday' },
    { id: 1, label: 'monday' },
  ];

  protected readonly apiKeyDraft = signal('');
  protected readonly apiBaseUrlDraft = signal(DEFAULT_SYNC_CONFIG.apiBaseUrl);
  protected readonly canEnableSync = computed(() => this.apiKeyDraft().trim().length > 0);
  protected readonly syncStatusText = computed(() => {
    switch (this.sync.status()) {
      case 'disabled':
        return 'local only';
      case 'syncing':
        return 'syncing...';
      case 'error':
        return this.sync.error() ?? 'sync failed';
      default:
        return 'sync enabled';
    }
  });
  protected readonly lastSyncedLabel = computed(() => {
    const timestamp = this.sync.lastSyncedAt();
    if (!timestamp) return 'never synced';
    return `last synced ${new Date(timestamp).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    })}`;
  });

  constructor() {
    const config = this.sync.config();
    this.apiKeyDraft.set(config.apiKey);
    this.apiBaseUrlDraft.set(config.apiBaseUrl);
  }

  protected onApiKeyInput(event: Event): void {
    this.apiKeyDraft.set((event.target as HTMLInputElement).value);
  }

  protected onApiBaseUrlInput(event: Event): void {
    this.apiBaseUrlDraft.set((event.target as HTMLInputElement).value);
  }

  protected saveSyncSettings(): void {
    const apiKey = this.apiKeyDraft().trim();
    const apiBaseUrl = this.apiBaseUrlDraft().trim() || DEFAULT_SYNC_CONFIG.apiBaseUrl;

    if (this.sync.enabled() && !apiKey) {
      this.notify.error('api key is required while sync is enabled');
      const stored = this.sync.config();
      this.apiKeyDraft.set(stored.apiKey);
      this.apiBaseUrlDraft.set(stored.apiBaseUrl);
      return;
    }

    this.apiKeyDraft.set(apiKey);
    this.apiBaseUrlDraft.set(apiBaseUrl);
    this.sync.updateConfig({ apiKey, apiBaseUrl });
  }

  protected toggleSync(enabled: boolean): void {
    const apiKey = this.apiKeyDraft().trim();
    if (enabled && !apiKey) {
      this.notify.error('enter the sync api key to enable sync');
      return;
    }

    const apiBaseUrl = this.apiBaseUrlDraft().trim() || DEFAULT_SYNC_CONFIG.apiBaseUrl;
    this.apiKeyDraft.set(apiKey);
    this.apiBaseUrlDraft.set(apiBaseUrl);
    this.sync.updateConfig({ enabled, apiKey, apiBaseUrl });
    this.notify.info(enabled ? 'sync enabled' : 'sync disabled');
  }

  protected async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigate(['/login']);
  }

  protected async syncNow(): Promise<void> {
    const synced = await this.sync.syncNow();
    if (synced) {
      this.notify.success('sync complete');
    } else if (this.sync.error()) {
      this.notify.error(this.sync.error() ?? 'sync failed');
    }
  }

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
        message: `import ${this.backupService.describeImport(summary)}? this will replace all existing data.`,
        confirmText: 'import',
        isDanger: true,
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

  async importDaylioCsv(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const confirmed = await this.dialogService.confirm({
      title: 'import from daylio?',
      message:
        'days you already have in my_mood are kept as they are; only missing days from the daylio csv will be added. daylio activities become tags in the activities group and scales become scale metrics. continue?',
      confirmText: 'import',
    });
    if (!confirmed) return;

    try {
      const result = await this.backupService.importDaylioCsv(file);
      if (result.addedDays === 0) {
        this.notify.info('no new days to import from daylio');
        return;
      }
      const skipped = result.skippedDays > 0 ? `, ${result.skippedDays} kept as-is` : '';
      const parts: string[] = [];
      if (result.addedTags > 0) parts.push(`${result.addedTags} new tags`);
      if (result.addedScaleMetrics > 0)
        parts.push(`${result.addedScaleMetrics} new scale trackers`);
      const extras = parts.length > 0 ? ` and ${parts.join(', ')}` : '';
      this.notify.success(`imported ${result.addedDays} days${extras}${skipped}`);
    } catch {
      this.notify.error('failed to import daylio csv. invalid file format.');
    }
  }
}
