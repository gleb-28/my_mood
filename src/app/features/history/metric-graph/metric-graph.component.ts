import {
  Component,
  computed,
  input,
  ElementRef,
  viewChild,
  AfterViewInit,
  OnDestroy,
  effect,
} from '@angular/core';
import { lineChart } from 'chartist';
import { ScaleMetric } from '../../metrics/data/scale-metrics.models';
import { MoodEntry } from '../../moods/data/mood.models';
import { isOnDay, startOfDay } from '../../../shared/helpers/date.helpers';

@Component({
  selector: 'app-metric-graph',
  standalone: true,
  templateUrl: './metric-graph.component.html',
  styleUrl: './metric-graph.component.scss',
})
export class MetricGraphComponent implements AfterViewInit, OnDestroy {
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();
  metric = input.required<ScaleMetric>();

  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  private chart: any = null;

  protected hasData = computed(() => this.chartData().series.length > 0);

  protected chartData = computed(() => {
    const month = this.currentMonth();
    const m = this.metric();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const series: (number | null)[] = [];
    const labels: string[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStart = startOfDay(new Date(year, monthIndex, day));
      const dayEntries = this.entries().filter((e) => isOnDay(e.timestamp, dayStart));

      labels.push(String(day));

      const val =
        dayEntries.length > 0
          ? (dayEntries[dayEntries.length - 1].scaleMetrics?.find((x) => x.scaleMetricId === m.id)
              ?.value ?? null)
          : null;

      series.push(val);
    }

    let firstIndex = series.findIndex((s) => s !== null);
    let lastIndex = -1;
    for (let i = series.length - 1; i >= 0; i--) {
      if (series[i] !== null) {
        lastIndex = i;
        break;
      }
    }
    if (firstIndex === -1) return { series: [], labels: [] };

    return {
      series: series.slice(firstIndex, lastIndex + 1),
      labels: labels.slice(firstIndex, lastIndex + 1),
    };
  });

  protected seriesData = computed(() => this.chartData().series);
  protected labels = computed(() => this.chartData().labels);

  private rebuildEffect = effect(() => {
    const _labels = this.labels();
    const _series = this.seriesData();
    void _labels;
    void _series;
    this.renderChart();
  });

  ngAfterViewInit() {
    this.renderChart();
  }

  ngOnDestroy() {
    const container = this.chartContainer()?.nativeElement;
    if (container) container.innerHTML = '';
    this.chart = null;
  }

  private renderChart() {
    const container = this.chartContainer()?.nativeElement;
    if (!container) return;

    container.innerHTML = '';

    const labels = this.labels();
    const series = this.seriesData();
    const m = this.metric();

    if (series.every((v) => v === null)) return;

    this.chart = lineChart(
      container,
      { labels, series: [series] },
      {
        low: m.min - 0.5,
        high: m.max + 0.5,
        showArea: true,
        showPoint: true,
        fullWidth: true,
        chartPadding: { top: 12, right: 18, bottom: 0, left: 0 },
        lineSmooth: true,
        axisX: {
          showLabel: true,
          showGrid: false,
          labelInterpolationFnc: (value: string, index: number) => {
            const total = labels.length;
            if (total <= 10) return value;
            if (total <= 20) return index % 2 === 0 ? value : null;
            return index % 3 === 0 ? value : null;
          },
        },
        axisY: {
          showLabel: true,
          showGrid: true,
          scaleMinSpace: 8,
          // Only show whole numbers on the scale
          labelInterpolationFnc: (value: number) => {
            const tick = Math.round(value);
            return tick >= m.min && tick <= m.max ? tick.toString() : null;
          },
        },
      },
    );
  }
}
