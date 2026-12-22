import { Injectable, computed, inject, signal } from '@angular/core';
import { ScaleMetricsRepository } from './scale-metrics.repository';
import { SCALE_METRIC_PRESETS, ScaleMetric, ScaleMetricValue } from './scale-metrics.models';
import { NotificationService } from '@core/services/notification.service';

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
      this._metrics.set(await this.repo.getAll());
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
      await this.delete(presetId);
      return;
    }
    const preset = SCALE_METRIC_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      try {
        await this.repo.put(preset);
        this._metrics.update((current) => [...current, preset]);
        this.notify.success(`added ${preset.label} scale tracker`);
      } catch (e) {
        this._error.set('Failed to add metric.');
        this.notify.error('failed to add scale tracker');
      }
    }
  }

  isPresetActive(presetId: string): boolean {
    return this.isActive(presetId);
  }

  async add(metric: ScaleMetric) {
    try {
      await this.repo.put(metric);
      this._metrics.update((current) => [...current, metric]);
      this.notify.success(`added ${metric.label}`);
    } catch (e) {
      this._error.set('Failed to add metric.');
      this.notify.error('failed to add scale tracker');
    }
  }

  /**
   * Adds several metrics in one transaction, emitting a single notification.
   * Returns false (and leaves state unchanged) when the write fails.
   */
  async addMany(metrics: ScaleMetric[]): Promise<boolean> {
    if (metrics.length === 0) return true;
    try {
      await this.repo.putMany(metrics);
      this._metrics.update((current) => [...current, ...metrics]);
      this.notify.success(
        metrics.length === 1 ? 'added 1 scale tracker' : `added ${metrics.length} scale trackers`,
      );
      return true;
    } catch (e) {
      this._error.set('Failed to add metrics.');
      this.notify.error('failed to add scale trackers');
      return false;
    }
  }

  async update(id: string, data: Partial<ScaleMetric>) {
    const existing = this.getById(id);
    if (!existing) return;
    const updated: ScaleMetric = { ...existing, ...data };
    try {
      await this.repo.put(updated);
      this._metrics.update((current) => current.map((m) => (m.id === id ? updated : m)));
      this.notify.success(`updated ${updated.label}`);
    } catch (e) {
      this._error.set('Failed to update metric.');
      this.notify.error('failed to update scale tracker');
    }
  }

  async delete(id: string) {
    const removed = this.getById(id);
    try {
      await this.repo.delete(id);
      this._metrics.update((current) => current.filter((m) => m.id !== id));
      this.notify.success(`deleted ${removed?.label ?? 'scale tracker'}`);
    } catch (e) {
      this._error.set('Failed to delete metric.');
      this.notify.error('failed to delete scale tracker');
    }
  }

  /** Replaces every metric with the given set (used by backup import). */
  async replaceAll(metrics: ScaleMetric[]) {
    try {
      await this.repo.replaceAll(metrics);
      this._metrics.set(metrics);
    } catch (e) {
      this._error.set('Failed to import metrics.');
      await this.load();
      throw e;
    }
  }

  /** Deletes every metric. */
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
