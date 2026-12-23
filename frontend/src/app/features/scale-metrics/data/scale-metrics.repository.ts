import { Injectable } from '@angular/core';
import { getStore } from '@core/data/idb';
import { ScaleMetric } from './scale-metrics.models';

@Injectable({ providedIn: 'root' })
export class ScaleMetricsRepository {
  async getAll(): Promise<ScaleMetric[]> {
    const store = await getStore('scaleMetrics');
    return store.getAll();
  }

  /** Insert or update a metric. */
  async put(metric: ScaleMetric): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await store.put(metric);
  }

  /** Insert or update several metrics in a single transaction. */
  async putMany(metrics: ScaleMetric[]): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    const tx = store.transaction;
    for (const metric of metrics) await store.put(metric);
    await tx.done;
  }

  async delete(id: string): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await store.delete(id);
  }

  /** Replaces all stored metrics with the given list. */
  async replaceAll(metrics: ScaleMetric[]): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    const tx = store.transaction;
    await store.clear();
    for (const metric of metrics) await store.put(metric);
    await tx.done;
  }

  async clear(): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await store.clear();
  }
}
