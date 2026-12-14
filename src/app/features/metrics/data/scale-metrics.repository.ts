import { Injectable } from '@angular/core';
import { getStore } from '../../../core/data/idb';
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

  async delete(id: string): Promise<void> {
    const store = await getStore('scaleMetrics', 'readwrite');
    await store.delete(id);
  }
}
