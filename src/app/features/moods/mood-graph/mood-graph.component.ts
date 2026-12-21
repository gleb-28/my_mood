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
import { DecimalPipe } from '@angular/common';
import { MoodEntry, MOOD_SCALE, MoodScore } from '@features/moods/data/mood.models';
import { buildMoodSeries, buildYearMoodSeries } from '@features/history/data/history.stats';
import { HistoryRange } from '@features/history/data/history.models';
import { lineChart } from 'chartist';

@Component({
  selector: 'app-mood-graph',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './mood-graph.component.html',
  styleUrl: './mood-graph.component.scss',
})
export class MoodGraphComponent implements AfterViewInit, OnDestroy {
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();
  /** Which period the anchor date represents; drives the chart's day labels. */
  range = input<HistoryRange>('month');

  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');

  private chart: any = null;

  protected readonly MOOD_SCALE = MOOD_SCALE;

  protected moodData = computed(() =>
    this.range() === 'year'
      ? buildYearMoodSeries(this.entries(), this.currentMonth())
      : buildMoodSeries(this.entries(), this.currentMonth(), this.range()),
  );

  protected seriesData = computed(() => this.moodData().series);
  protected labels = computed(() => this.moodData().labels);
  protected graphPoints = computed(() => this.moodData().points);

  protected averageScore = computed(() => {
    const pts = this.graphPoints();
    if (pts.length === 0) return 0;
    return pts.reduce((s, p) => s + p.score, 0) / pts.length;
  });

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
    const isYear = this.range() === 'year';

    if (series.every((v) => v === null)) return;

    this.chart = lineChart(
      container,
      { labels, series: [series] },
      {
        low: 0.5,
        high: 5.5,
        showArea: true,
        showPoint: true,
        fullWidth: true,
        chartPadding: { top: 0, right: 18, bottom: 0, left: 0 },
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
          ticks: [1, 2, 3, 4, 5],
          labelInterpolationFnc: (value: MoodScore) => {
            if (value >= 1 && value <= 5) return MOOD_SCALE[value].icon;
            return null;
          },
        },
      },
    );
  }

  getAverageColor(): string {
    const avg = this.averageScore();
    if (avg >= 4.5) return this.MOOD_SCALE[5].color;
    if (avg >= 3.5) return this.MOOD_SCALE[4].color;
    if (avg >= 2.5) return this.MOOD_SCALE[3].color;
    if (avg >= 1.5) return this.MOOD_SCALE[2].color;
    return this.MOOD_SCALE[1].color;
  }
}
