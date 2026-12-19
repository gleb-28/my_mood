import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MoodState } from '@features/moods/data/mood.state';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { TAG_GROUP_COLORS } from '@features/tags/data/tag.models';
import {
  SCALE_METRIC_COLORS,
  SCALE_METRIC_PRESETS,
  ScaleMetric,
} from '@features/scale-metrics/data/scale-metrics.models';
import { AppSettingsState } from './app-settings.state';
import { BACKUP_VERSION, BackupData } from './backup.models';
import { buildEntriesCsv } from './export-csv';
import { DaylioScale, daylioRowsToEntries, parseDaylioCsv } from './daylio-import';

export interface ImportSummary {
  entries: number;
  scaleMetrics: number;
  checkIns: number;
  tags: number;
  tagGroups: number;
  hasSettings: boolean;
}

/** Result of importing a Daylio CSV: what was added, what was skipped. */
export interface DaylioImportResult {
  /** Days present in the CSV. */
  totalDays: number;
  /** Days whose entry was added (the day had no existing entry). */
  addedDays: number;
  /** Days skipped because my_mood already had an entry for them. */
  skippedDays: number;
  /** New tags created in the `activities` tag group from Daylio activities. */
  addedTags: number;
  /** New custom scale metrics created from Daylio scales. */
  addedScaleMetrics: number;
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
  private document = inject(DOCUMENT);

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

    const a = this.document.createElement('a');
    a.href = url;
    a.download = filename;
    this.document.body.appendChild(a);
    a.click();
    this.document.body.removeChild(a);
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

  /**
   * Imports a Daylio CSV export. Only days we don't already have are added —
   * an existing my_mood entry for a date is never replaced.
   *
   * Daylio `activities` become tags: any existing tag with the same label
   * (case-insensitive, any group) is reused; missing tags are created in the
   * `activities` tag group. Daylio `scales` become
   * scale metric values: `Stress` / `Energy` map to the built-in presets, and
   * any other scale creates/reuses a custom scale metric by label.
   */
  async importDaylioCsv(file: File): Promise<DaylioImportResult> {
    const text = await file.text();
    const rows = parseDaylioCsv(text);
    const converted = daylioRowsToEntries(rows, () => crypto.randomUUID());

    const existingDays = new Set(
      this.moodState.entries().map((e) => new Date(e.timestamp).getTime()),
    );
    const missing = converted.filter((c) => !existingDays.has(c.entry.timestamp));
    const skippedDays = converted.length - missing.length;

    let addedTags = 0;
    let addedScaleMetrics = 0;

    // Activities → tags: reuse any existing tag with the same label
    // (case-insensitive, across all groups); create missing ones in the
    // `activities` group.
    const tagsByLabel = new Map<string, string>();
    for (const tag of this.tagsState.tags()) {
      const key = tag.label.trim().toLowerCase();
      if (key && !tagsByLabel.has(key)) tagsByLabel.set(key, tag.id);
    }

    let activitiesGroupId: string | undefined;
    const ensureActivitiesGroup = async (): Promise<string | undefined> => {
      if (activitiesGroupId) return activitiesGroupId;
      let group = this.tagsState
        .groups()
        .find((g) => g.label.trim().toLowerCase() === 'activities');
      if (!group) {
        group = await this.tagsState.addGroup(
          'activities',
          TAG_GROUP_COLORS[this.tagsState.groups().length % TAG_GROUP_COLORS.length],
        );
      }
      activitiesGroupId = group?.id;
      return activitiesGroupId;
    };

    for (const { entry, activities } of missing) {
      for (const activity of activities) {
        const label = activity.trim().replace(/^#/, '');
        const key = label.toLowerCase();
        if (!key) continue;

        let tagId = tagsByLabel.get(key);
        if (!tagId) {
          const groupId = await ensureActivitiesGroup();
          if (!groupId) continue;
          const tag = await this.tagsState.addTag(label, groupId);
          if (!tag) continue;
          tagId = tag.id;
          tagsByLabel.set(key, tagId);
          addedTags++;
        }
        if (!entry.tags.includes(tagId)) entry.tags.push(tagId);
      }
    }

    // Scales → scale metric values (built-in presets or custom metrics).
    const metricsByName = new Map(
      this.scaleMetricsState
        .metrics()
        .map((m) => [m.label.trim().toLowerCase(), m] as [string, ScaleMetric]),
    );

    const resolveMetricId = async (scale: DaylioScale): Promise<string> => {
      const name = scale.name.trim();
      const key = name.toLowerCase();

      const preset = SCALE_METRIC_PRESETS.find(
        (p) => p.label.trim().toLowerCase() === key,
      );
      if (preset) {
        if (!this.scaleMetricsState.isPresetActive(preset.id)) {
          await this.scaleMetricsState.togglePreset(preset.id);
        }
        metricsByName.set(key, preset);
        return preset.id;
      }

      let metric = metricsByName.get(key);
      if (!metric) {
        const max = scale.max ?? (scale.value > 10 ? Math.ceil(scale.value) : 10);
        metric = {
          id: 'custom-' + crypto.randomUUID(),
          label: name,
          min: 1,
          max: Math.max(2, max),
          icon: 'insights',
          color: SCALE_METRIC_COLORS[addedScaleMetrics % SCALE_METRIC_COLORS.length],
          isPreset: false,
          isEmoji: false,
        };
        await this.scaleMetricsState.add(metric);
        metricsByName.set(key, metric);
        addedScaleMetrics++;
      }
      return metric.id;
    };

    for (const { entry, scales } of missing) {
      for (const scale of scales) {
        const scaleMetricId = await resolveMetricId(scale);
        entry.scaleMetrics.push({ scaleMetricId, value: scale.value });
      }
    }

    const added = await this.moodState.addMissingEntries(missing.map((c) => c.entry));

    return {
      totalDays: converted.length,
      addedDays: added.length,
      skippedDays,
      addedTags,
      addedScaleMetrics,
    };
  }
}
