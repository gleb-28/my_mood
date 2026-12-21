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
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { MoodEntry } from '@features/moods/data/mood.models';
import {
  buildScaleMetricSeries,
  buildYearScaleMetricSeries,
} from '@features/history/data/history.stats';
import { HistoryRange } from '@features/history/data/history.models';

@Component({
  selector: 'app-scale-metric-graph',
  standalone: true,
  templateUrl: './scale-metric-graph.component.html',
  styleUrl: './scale-metric-graph.component.scss',
})
export class ScaleMetricGraphComponent implements AfterViewInit, OnDestroy {
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();
  scaleMetric = input.required<ScaleMetric>();
  /** Which period the anchor date represents; drives the chart's day labels. */
  range = input<HistoryRange>('month');

  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  private chart: any = null;

  protected chartData = computed(() =>
    this.range() === 'year'
      ? buildYearScaleMetricSeries(this.entries(), this.currentMonth(), this.scaleMetric())
      : buildScaleMetricSeries(
          this.entries(),
          this.currentMonth(),
          this.scaleMetric(),
          this.range(),
        ),
  );

  protected hasData = computed(() => this.chartData().series.some((value) => value !== null));

  protected seriesData = computed(() => this.chartData().series);
  protected labels = computed(() => this.chartData().labels);

  private rebuildEffect = effect(() => {
    void this.labels();
    void this.seriesData();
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
    const m = this.scaleMetric();
    const isYear = this.range() === 'year';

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
          labelOffset: {
            x: 0,
            y: 0,
          },
          labelInterpolationFnc: (value: string, index: number) => {
            if (isYear) return value || null;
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
          labelInterpolationFnc: (value: number) => {
            const tick = Math.round(value);
            return tick >= m.min && tick <= m.max ? tick.toString() : null;
          },
        },
      },
    );
  }
}
