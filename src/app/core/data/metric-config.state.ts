import { Injectable, signal, computed } from '@angular/core';
import { UserMetric, UserMetricDefinition } from './mood.model';

const STORAGE_KEY = 'mood_tracker_metric_definitions';

export const METRIC_PRESETS: UserMetricDefinition[] = [
  {
    id: 'preset-stress',
    label: 'Stress',
    min: 1,
    max: 10,
    icon: 'waves',
    color: '#D9361E',
    isPreset: true,
    isEmoji: false,
  },
  {
    id: 'preset-energy',
    label: 'energy',
    min: 1,
    max: 10,
    icon: 'bolt',
    color: '#F2A900',
    isPreset: true,
    isEmoji: false,
  },
];

export const CUSTOM_METRIC_COLORS = [
  '#E65747',
  '#f97316',
  '#FF9808',
  '#637545',
  '#4ADD82',
  '#123458',
  '#9FA0FF',
  '#6061B6',
  '#FF6082',
  '#3A506B',
];

@Injectable({ providedIn: 'root' })
export class MetricConfigState {
  private _definitions = signal<UserMetricDefinition[]>(this.loadFromStorage());
  readonly definitions = this._definitions.asReadonly();

  readonly activePresets = computed(() => this._definitions().filter((d) => d.isPreset));

  readonly customMetrics = computed(() => this._definitions().filter((d) => !d.isPreset));

  public isMetricActive(definitionId: string): boolean {
    return this.definitions().some((d) => d.id === definitionId);
  }

  public getActiveMetrics(metrics: UserMetric[] | undefined): UserMetric[] {
    if (!metrics) return [];
    return metrics.filter((m) => this.isMetricActive(m.definitionId));
  }

  private loadFromStorage(): UserMetricDefinition[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      // If empty, return presets by default
      return stored ? JSON.parse(stored) : [...METRIC_PRESETS];
    } catch {
      return [...METRIC_PRESETS];
    }
  }

  togglePreset(presetId: string) {
    this._definitions.update((current) => {
      const exists = current.find((d) => d.id === presetId);
      if (exists) {
        // Remove it (toggle off)
        return current.filter((d) => d.id !== presetId);
      } else {
        // Add it back from the master list (toggle on)
        const preset = METRIC_PRESETS.find((p) => p.id === presetId);
        return preset ? [...current, preset] : current;
      }
    });
    this.saveToStorage();
  }

  isPresetActive(presetId: string): boolean {
    return this._definitions().some((d) => d.id === presetId);
  }

  private saveToStorage() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this._definitions()));
  }

  addCustomMetric(def: UserMetricDefinition) {
    this._definitions.update((current) => [...current, def]);
    this.saveToStorage();
  }

  updateCustomMetric(id: string, data: Partial<UserMetricDefinition>) {
    this._definitions.update((current) =>
      current.map((d) => (d.id === id ? { ...d, ...data } : d)),
    );
    this.saveToStorage();
  }

  deleteCustomMetric(id: string) {
    this._definitions.update((current) => current.filter((d) => d.id !== id));
    this.saveToStorage();
  }
}
