import { Injectable, computed, inject, signal } from '@angular/core';
import { ScaleMetricsRepository } from './scale-metrics.repository';
import {
  SCALE_METRIC_PRESETS,
  ScaleMetric,
  ScaleMetricInput,
  ScaleMetricValue,
} from './scale-metrics.models';
import { normalizeSyncMeta } from '@core/data/sync.models';
import { NotificationService } from '@core/services/notification.service';
import { normalizeMetricColor } from '@shared/helpers/color-tokens';

function normalizeMetric(metric: ScaleMetric): ScaleMetric {
  const color = normalizeMetricColor(metric.color);
  return color === metric.color ? metric : { ...metric, color };
}

// A scale metric value enriched with its settings definition for display.
export interface ResolvedScaleMetric extends ScaleMetricValue {
  label: string;
  min: number;
  max: number;
  icon: string;
  color: string;
  isEmoji: boolean;
}

@Injectable({ providedIn: 'root' })
export class ScaleMetricsState {
  private repo = inject(ScaleMetricsRepository);
  private notify = inject(NotificationService);

  private _metrics = signal<ScaleMetric[]>([]);
  private _isLoading = signal(false);
  private _error = signal<string | null>(null);

  readonly metrics = this._metrics.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly activePresets = computed(() => this._metrics().filter((m) => m.isPreset));
  readonly customMetrics = computed(() => this._metrics().filter((m) => !m.isPreset));

  async load(): Promise<void> {
    this._isLoading.set(true);
    this._error.set(null);
    try {
      this._metrics.set((await this.repo.getAll()).map(normalizeMetric));
    } catch (e) {
      this._error.set('Failed to load metrics.');
    } finally {
      this._isLoading.set(false);
    }
  }

  isActive(scaleMetricId: string): boolean {
    return this._metrics().some((m) => m.id === scaleMetricId);
  }

  getById(scaleMetricId: string): ScaleMetric | undefined {
    return this._metrics().find((m) => m.id === scaleMetricId);
  }

  /** Joins stored values with their settings definitions, dropping removed metrics. */
  resolve(values: ScaleMetricValue[] | undefined): ResolvedScaleMetric[] {
    if (!values) return [];
    return values.flatMap((v) => {
      const def = this.getById(v.scaleMetricId);
      if (!def) return [];
      return [
        {
          scaleMetricId: v.scaleMetricId,
          value: v.value,
          label: def.label,
          min: def.min,
          max: def.max,
          icon: def.icon,
          color: def.color,
          isEmoji: def.isEmoji,
        },
      ];
    });
  }

  async togglePreset(presetId: string) {
    if (this.isActive(presetId)) {
      await this.remove(presetId, 'disabled');
      return;
    }
    const preset = SCALE_METRIC_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      try {
        const saved = await this.repo.put({
          ...preset,
          color: normalizeMetricColor(preset.color),
        });
        this._metrics.update((current) => [...current, saved]);
        this.notify.success(`enabled ${saved.label}`);
      } catch (e) {
        this._error.set('Failed to add metric.');
        this.notify.error('failed to enable scale tracker');
      }
    }
  }

  isPresetActive(presetId: string): boolean {
    return this.isActive(presetId);
  }

  async add(metric: ScaleMetricInput) {
    try {
      const saved = await this.repo.put({ ...metric, color: normalizeMetricColor(metric.color) });
      this._metrics.update((current) => [...current, saved]);
      this.notify.success(`added ${saved.label}`);
    } catch (e) {
      this._error.set('Failed to add metric.');
      this.notify.error('failed to add scale tracker');
    }
  }

  /**
   * Adds several metrics in one transaction, emitting a single notification.
   * Returns false (and leaves state unchanged) when the write fails.
   */
  async addMany(metrics: ScaleMetricInput[]): Promise<boolean> {
    if (metrics.length === 0) return true;
    try {
      const saved = await this.repo.putMany(
        metrics.map((metric) => ({ ...metric, color: normalizeMetricColor(metric.color) })),
      );
      this._metrics.update((current) => [...current, ...saved]);
      this.notify.success(
        saved.length === 1 ? 'added 1 scale tracker' : `added ${saved.length} scale trackers`,
      );
      return true;
    } catch (e) {
      this._error.set('Failed to add metrics.');
      this.notify.error('failed to add scale trackers');
      return false;
    }
  }

  async update(id: string, data: Partial<ScaleMetricInput>) {
    const existing = this.getById(id);
    if (!existing) return;
    const updated = {
      ...existing,
      ...data,
      ...(data.color === undefined ? {} : { color: normalizeMetricColor(data.color) }),
    };
    try {
      const saved = await this.repo.put(updated);
      this._metrics.update((current) => current.map((m) => (m.id === id ? saved : m)));
      this.notify.success(`updated ${saved.label}`);
    } catch (e) {
      this._error.set('Failed to update metric.');
      this.notify.error('failed to update scale tracker');
    }
  }

  async delete(id: string) {
    await this.remove(id, 'deleted');
  }

  private async remove(id: string, action: 'deleted' | 'disabled') {
    const removed = this.getById(id);
    try {
      await this.repo.delete(id);
      this._metrics.update((current) => current.filter((m) => m.id !== id));
      this.notify.success(`${action} ${removed?.label ?? 'scale tracker'}`);
    } catch (e) {
      this._error.set('Failed to delete metric.');
      this.notify.error(`failed to ${action === 'disabled' ? 'disable' : 'delete'} scale tracker`);
    }
  }

  /** Replaces every metric with the given set (used by backup import). */
  async replaceAll(metrics: ScaleMetric[]) {
    const now = Date.now();
    const normalized = metrics.map((metric) => normalizeSyncMeta(normalizeMetric(metric), now));
    try {
      await this.repo.replaceAll(normalized);
      this._metrics.set(normalized.filter((metric) => !metric.isDeleted));
    } catch (e) {
      this._error.set('Failed to import metrics.');
      await this.load();
      throw e;
    }
  }

  /** Soft-deletes every metric. */
  async clear() {
    try {
      await this.repo.clear();
      this._metrics.set([]);
    } catch (e) {
      this._error.set('Failed to clear metrics.');
      throw e;
    }
  }
}
