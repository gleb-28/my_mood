import { Injectable, inject } from '@angular/core';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { AppSettingsState } from './app-settings.state';
import { BACKUP_VERSION, BackupData } from './backup.models';
import { buildEntriesCsv } from './export-csv';

export interface ImportSummary {
  entries: number;
  scaleMetrics: number;
  checkIns: number;
  tags: number;
  tagGroups: number;
  hasSettings: boolean;
}

/**
 * Owns the full data import/export/clear workflow across all feature states,
 * so settings components stay presentation-only.
 */
@Injectable({ providedIn: 'root' })
export class BackupService {
  private moodState = inject(MoodState);
  private scaleMetricsState = inject(ScaleMetricsState);
  private checkInsState = inject(CheckInsState);
  private tagsState = inject(TagsState);
  private appSettingsState = inject(AppSettingsState);

  /** Builds a snapshot of all persisted data. */
  buildBackup(): BackupData {
    return {
      version: BACKUP_VERSION,
      exportedAt: Date.now(),
      entries: this.moodState.entries(),
      scaleMetrics: this.scaleMetricsState.metrics(),
      checkIns: this.checkInsState.checkIns(),
      tagGroups: this.tagsState.groups(),
      tags: this.tagsState.tags(),
      appSettings: this.appSettingsState.settings(),
    };
  }

  /** Builds a backup and triggers a browser download of the JSON file. */
  exportToFile(): void {
    const backup = this.buildBackup();
    const json = JSON.stringify(backup, null, 2);
    this.download(`my_mood-backup-${new Date().toISOString().split('T')[0]}.json`, json, 'application/json');
  }

  /**
   * Builds a human-readable CSV of all mood entries (labels instead of ids)
   * and triggers a browser download.
   */
  exportCsvToFile(): void {
    const csv = buildEntriesCsv({
      entries: this.moodState.entries(),
      scaleMetrics: this.scaleMetricsState.metrics(),
      checkIns: this.checkInsState.checkIns(),
      tagGroups: this.tagsState.groups(),
      tags: this.tagsState.tags(),
    });
    // BOM so Excel opens UTF-8 (emoji, accents) correctly.
    this.download(
      `my_mood-entries-${new Date().toISOString().split('T')[0]}.csv`,
      '\uFEFF' + csv,
      'text/csv;charset=utf-8',
    );
  }

  private download(filename: string, content: string, type: string): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * Reads and validates a backup file. Throws on malformed input.
   * Accepts both the current format and the legacy entries-only (v1) format.
   */
  async parseBackup(file: File): Promise<BackupData> {
    const text = await file.text();
    const data = JSON.parse(text) as Partial<BackupData>;

    if (!data || typeof data.version !== 'number' || !Array.isArray(data.entries)) {
      throw new Error('Invalid backup file');
    }

    return {
      version: data.version,
      exportedAt: data.exportedAt ?? Date.now(),
      entries: data.entries,
      scaleMetrics: Array.isArray(data.scaleMetrics) ? data.scaleMetrics : undefined,
      checkIns: Array.isArray(data.checkIns) ? data.checkIns : undefined,
      tagGroups: Array.isArray(data.tagGroups) ? data.tagGroups : undefined,
      tags: Array.isArray(data.tags) ? data.tags : undefined,
      appSettings: data.appSettings,
    };
  }

  /** Summary of what a parsed backup contains (for the confirm dialog). */
  summarize(backup: BackupData): ImportSummary {
    const hasSettings =
      backup.scaleMetrics !== undefined ||
      backup.checkIns !== undefined ||
      backup.tags !== undefined ||
      backup.tagGroups !== undefined ||
      backup.appSettings !== undefined;

    return {
      entries: backup.entries.length,
      scaleMetrics: backup.scaleMetrics?.length ?? 0,
      checkIns: backup.checkIns?.length ?? 0,
      tags: backup.tags?.length ?? 0,
      tagGroups: backup.tagGroups?.length ?? 0,
      hasSettings,
    };
  }

  /** Human-readable summary of an import (for the confirm dialog). */
  describeImport(summary: ImportSummary): string {
    const parts = [`${summary.entries} mood entries`];
    if (summary.hasSettings) {
      parts.push(`${summary.scaleMetrics} scale metrics`);
      parts.push(`${summary.checkIns} check-ins`);
      parts.push(`${summary.tags} tags in ${summary.tagGroups} groups`);
    }
    return parts.join(', ');
  }

  /**
   * Replaces all persisted data with the contents of the backup.
   * Entries are always replaced; settings are replaced only when the backup
   * carries them (legacy v1 files leave existing settings untouched).
   */
  async importBackup(backup: BackupData): Promise<ImportSummary> {
    const summary = this.summarize(backup);

    await this.moodState.replaceEntries(backup.entries);

    if (backup.scaleMetrics !== undefined) {
      await this.scaleMetricsState.replaceAll(backup.scaleMetrics);
    }
    if (backup.checkIns !== undefined) {
      await this.checkInsState.replaceAll(backup.checkIns);
    }
    if (backup.tagGroups !== undefined || backup.tags !== undefined) {
      await this.tagsState.replaceAll(backup.tagGroups ?? [], backup.tags ?? []);
    }
    if (backup.appSettings !== undefined) {
      await this.appSettingsState.replace(backup.appSettings);
    }

    return summary;
  }

  /** Deletes all mood entries and resets all settings to defaults. */
  async clearAllData(): Promise<void> {
    await this.moodState.clearEntries();
    await this.scaleMetricsState.clear();
    await this.checkInsState.clear();
    await this.tagsState.clear();
    await this.appSettingsState.reset();
  }
}
