import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MoodState } from '@features/moods/data/mood.state';
import { moodDayKey, normalizeMoodEntry } from '@features/moods/data/mood.models';
import { ScaleMetricsState } from '@features/scale-metrics/data/scale-metrics.state';
import { CheckInsState } from '@features/check-ins/data/check-in.state';
import { TagsState } from '@features/tags/data/tag.state';
import { TAG_GROUP_COLORS } from '@features/tags/data/tag.models';
import {
  SCALE_METRIC_COLORS,
  SCALE_METRIC_PRESETS,
  ScaleMetricInput,
} from '@features/scale-metrics/data/scale-metrics.models';
import { AppSettingsState } from './app-settings.state';
import { SyncMeta } from '@core/data/sync.models';
import { BACKUP_VERSION, BackupData } from './backup.models';
import { BackupRepository } from './backup.repository';
import { buildEntriesCsv } from './export-csv';
import { DaylioScale, daylioRowsToEntries, parseDaylioCsv } from './daylio-import';
import { SyncService } from '@core/services/sync.service';

export interface ImportSummary {
  entries: number;
  scaleMetrics: number;
  checkIns: number;
  tags: number;
  tagGroups: number;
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

/** Drops the local-only pending-push marker from exported backup records. */
function stripLocalFlags<T extends SyncMeta>(record: T): T {
  const { dirty: _dirty, ...rest } = record;
  return rest as T;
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
  private backupRepo = inject(BackupRepository);
  private document = inject(DOCUMENT);
  private syncService = inject(SyncService);

  /** Builds a snapshot of all persisted data. */
  buildBackup(): BackupData {
    return {
      version: BACKUP_VERSION,
      exportedAt: Date.now(),
      entries: this.moodState.entries().map(stripLocalFlags),
      scaleMetrics: this.scaleMetricsState.metrics().map(stripLocalFlags),
      checkIns: this.checkInsState.checkIns().map(stripLocalFlags),
      tagGroups: this.tagsState.groups().map(stripLocalFlags),
      tags: this.tagsState.tags().map(stripLocalFlags),
      appSettings: stripLocalFlags(this.appSettingsState.settings()),
    };
  }

  /** Builds a backup and triggers a browser download of the JSON file. */
  exportToFile(): void {
    const backup = this.buildBackup();
    const json = JSON.stringify(backup, null, 2);
    this.download(
      `my_mood-backup-${new Date().toISOString().split('T')[0]}.json`,
      json,
      'application/json',
    );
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
   * Reads and validates a current-format backup file. Throws on malformed or
   * unsupported input.
   */
  async parseBackup(file: File): Promise<BackupData> {
    const text = await file.text();
    const data = JSON.parse(text) as Partial<BackupData> | null;

    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      data.version !== BACKUP_VERSION ||
      typeof data.exportedAt !== 'number' ||
      !Array.isArray(data.entries) ||
      !Array.isArray(data.scaleMetrics) ||
      !Array.isArray(data.checkIns) ||
      !Array.isArray(data.tagGroups) ||
      !Array.isArray(data.tags) ||
      !data.appSettings ||
      typeof data.appSettings !== 'object' ||
      Array.isArray(data.appSettings)
    ) {
      throw new Error('Invalid backup file');
    }

    return {
      version: data.version,
      exportedAt: data.exportedAt,
      entries: data.entries,
      scaleMetrics: data.scaleMetrics,
      checkIns: data.checkIns,
      tagGroups: data.tagGroups,
      tags: data.tags,
      appSettings: data.appSettings,
    };
  }

  /** Summary of what a parsed backup contains (for the confirm dialog). */
  summarize(backup: BackupData): ImportSummary {
    return {
      entries: backup.entries.length,
      scaleMetrics: backup.scaleMetrics.length,
      checkIns: backup.checkIns.length,
      tags: backup.tags.length,
      tagGroups: backup.tagGroups.length,
    };
  }

  /** Human-readable summary of an import (for the confirm dialog). */
  describeImport(summary: ImportSummary): string {
    return [
      `${summary.entries} mood entries`,
      `${summary.scaleMetrics} scale metrics`,
      `${summary.checkIns} check-ins`,
      `${summary.tags} tags in ${summary.tagGroups} groups`,
    ].join(', ');
  }

  /**
   * Replaces all persisted data with the contents of the backup.
   *
   * A restore is a deliberate global replacement: local rows/tombstones are
   * physically removed, the clear marker advances, and every restored record is
   * stamped as a fresh active write strictly after that marker. That makes the
   * restored data override existing server rows/tombstones (and survive an
   * earlier server clear) and lets other devices adopt it on their next sync.
   * The Daylio-only `imported` marker is preserved, so entries originally added
   * by the Daylio CSV importer keep showing "imported" after an export/restore
   * round trip.
   *
   * The write runs in one IndexedDB transaction, so a failure leaves the
   * previous data (and in-memory state) untouched. An immediate sync attempt is
   * made when sync is enabled; otherwise the pending replacement syncs later.
   */
  async importBackup(backup: BackupData): Promise<ImportSummary> {
    const summary = this.summarize(backup);
    const entries = backup.entries.map((entry) =>
      normalizeMoodEntry({
        ...entry,
        loggedAt: entry.loggedAt ?? entry.timestamp,
      }),
    );

    await this.backupRepo.replaceAll({
      entries,
      scaleMetrics: backup.scaleMetrics,
      checkIns: backup.checkIns,
      tagGroups: backup.tagGroups,
      tags: backup.tags,
      appSettings: { ...backup.appSettings, id: 'singleton' as const },
    });
    await this.reloadStates();
    void this.syncService.syncNow();

    return summary;
  }

  /** Physically deletes all records and resets all settings to defaults atomically. */
  async clearAllData(): Promise<void> {
    await this.backupRepo.clearAll();
    await this.reloadStates();
    void this.syncService.syncNow();
  }

  /** Re-hydrates every state signal from IndexedDB after a cross-store write. */
  private async reloadStates(): Promise<void> {
    await Promise.all([
      this.moodState.load(),
      this.scaleMetricsState.load(),
      this.checkInsState.load(),
      this.tagsState.load(),
      this.appSettingsState.load(),
    ]);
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

    const existingDays = new Set(this.moodState.entries().map((e) => moodDayKey(e)));
    const missing = converted.filter((c) => !existingDays.has(moodDayKey(c.entry)));
    const skippedDays = converted.length - missing.length;

    // Activities → tags: reuse any existing tag with the same label
    // (case-insensitive, across all groups); create missing ones in the
    // `activities` group. Plan all new labels first and write them in one batch.
    const tagsByLabel = new Map<string, string>();
    for (const tag of this.tagsState.tags()) {
      const key = tag.label.trim().toLowerCase();
      if (key && !tagsByLabel.has(key)) tagsByLabel.set(key, tag.id);
    }

    const newTagLabels = new Map<string, string>();
    for (const { activities } of missing) {
      for (const activity of activities) {
        const label = activity.trim().replace(/^#/, '');
        const key = label.toLowerCase();
        if (!key || tagsByLabel.has(key) || newTagLabels.has(key)) continue;
        newTagLabels.set(key, label);
      }
    }

    let addedTags = 0;
    if (newTagLabels.size > 0) {
      const activitiesGroup = this.tagsState
        .groups()
        .find((g) => g.label.trim().toLowerCase() === 'activities');
      const target = activitiesGroup
        ? { id: activitiesGroup.id }
        : {
            label: 'activities',
            color: TAG_GROUP_COLORS[this.tagsState.groups().length % TAG_GROUP_COLORS.length],
          };
      const { tags: createdTags } = await this.tagsState.addMany(
        [...newTagLabels.values()],
        target,
      );
      for (const tag of createdTags) {
        tagsByLabel.set(tag.label.trim().toLowerCase(), tag.id);
      }
      addedTags = createdTags.length;
    }

    for (const { entry, activities } of missing) {
      for (const activity of activities) {
        const label = activity.trim().replace(/^#/, '');
        const key = label.toLowerCase();
        if (!key) continue;
        const tagId = tagsByLabel.get(key);
        if (tagId && !entry.tags.includes(tagId)) entry.tags.push(tagId);
      }
    }

    // Scales → scale metric values (built-in presets or custom metrics).
    // Collect every missing preset/custom definition first, then write once.
    const metricsByName = new Map(
      this.scaleMetricsState
        .metrics()
        .map((m) => [m.label.trim().toLowerCase(), m] as [string, ScaleMetricInput]),
    );

    let addedScaleMetrics = 0;
    const metricsToAdd: ScaleMetricInput[] = [];
    const scheduledMetricIds = new Set<string>();

    const resolveMetricId = (scale: DaylioScale): string => {
      const name = scale.name.trim();
      const key = name.toLowerCase();

      const preset = SCALE_METRIC_PRESETS.find((p) => p.label.trim().toLowerCase() === key);
      if (preset) {
        if (
          !this.scaleMetricsState.isPresetActive(preset.id) &&
          !scheduledMetricIds.has(preset.id)
        ) {
          scheduledMetricIds.add(preset.id);
          metricsToAdd.push(preset);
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
        metricsToAdd.push(metric);
        scheduledMetricIds.add(metric.id);
        metricsByName.set(key, metric);
        addedScaleMetrics++;
      }
      return metric.id;
    };

    for (const { entry, scales } of missing) {
      for (const scale of scales) {
        const scaleMetricId = resolveMetricId(scale);
        entry.scaleMetrics.push({ scaleMetricId, value: scale.value });
      }
    }

    if (metricsToAdd.length > 0) {
      const metricsAdded = await this.scaleMetricsState.addMany(metricsToAdd);
      if (!metricsAdded) {
        const available = new Set(this.scaleMetricsState.metrics().map((m) => m.id));
        for (const { entry } of missing) {
          entry.scaleMetrics = entry.scaleMetrics.filter((value) =>
            available.has(value.scaleMetricId),
          );
        }
        addedScaleMetrics = 0;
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
