import { Injectable, inject } from '@angular/core';
import { getStore } from '@core/data/idb';
import { stampActive, stampDeleted } from '@core/data/sync.models';
import { SyncTriggerService } from '@core/services/sync-trigger.service';
import { clearSyncStore, replaceSyncStore } from '@core/data/sync.repository';
import { ScaleMetric, ScaleMetricInput } from './scale-metrics.models';

@Injectable({ providedIn: 'root' })
export class ScaleMetricsRepository {
  private syncTrigger = inject(SyncTriggerService);
  /** All active metrics. */
  async getAll(): Promise<ScaleMetric[]> {
    const store = await getStore('scaleMetrics');
    const all = await store.getAll();
    return all.filter((metric) => !metric.isDeleted);
  }

  /** Every record including soft-delete tombstones (for sync). */
  async getAllIncludingDeleted(): Promise<ScaleMetric[]> {
    const store = await getStore('scaleMetrics');
    return store.getAll();
  }

  /** Insert or update a metric, stamping fresh active sync metadata. */
  async put(metric: ScaleMetricInput | ScaleMetric): Promise<ScaleMetric> {
    const store = await getStore('scaleMetrics', 'readwrite');
    const saved: ScaleMetric = stampActive(metric);
    await store.put(saved);
    this.syncTrigger.notify();
    return saved;
  }

  /** Insert or update several metrics in a single transaction. */
  async putMany(metrics: (ScaleMetricInput | ScaleMetric)[]): Promise<ScaleMetric[]> {
    const now = Date.now();
    const saved: ScaleMetric[] = metrics.map((metric) => stampActive(metric, now));
    const store = await getStore('scaleMetrics', 'readwrite');
    const tx = store.transaction;
    for (const metric of saved) await store.put(metric);
    await tx.done;
    if (saved.length > 0) this.syncTrigger.notify();
    return saved;
  }

  /** Writes a record with its existing metadata preserved (sync/restore). */
  async putRaw(metric: ScaleMetric): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await store.put(metric);
    this.syncTrigger.notify();
  }

  /** Soft-delete a metric by id. */
  async delete(id: string): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    const existing = await store.get(id);
    if (!existing || existing.isDeleted) return;
    await store.put(stampDeleted(existing));
    this.syncTrigger.notify();
  }

  /** Replaces all metrics (preserving metadata); removed active metrics become tombstones. */
  async replaceAll(metrics: ScaleMetric[]): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await replaceSyncStore(store, metrics);
    this.syncTrigger.notify();
  }

  /** Soft-deletes every active metric. */
  async clear(): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await clearSyncStore(store);
    this.syncTrigger.notify();
  }
}
