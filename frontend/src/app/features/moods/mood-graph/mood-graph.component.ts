import {
  Component,
  computed,
  input,
  ElementRef,
  viewChild,
  OnDestroy,
  effect,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import {
  MoodEntry,
  MOOD_SCALE,
  MoodScore,
  moodColorForAverage,
} from '@features/moods/data/mood.models';
import { buildMoodSeries, buildYearMoodSeries } from '@features/history/data/history.stats';
import { HistoryRange } from '@features/history/data/history.models';
import { lineChart } from 'chartist';
import {
  MOOD_GRAPH_CHART_PADDING,
  MOOD_GRAPH_HIGH,
  MOOD_GRAPH_LOW,
  MOOD_GRAPH_Y_TICKS,
} from './mood-graph.constants';
import {
  applyMoodGraphColors,
  createMoodGraphGradientId,
  removeMoodGraphGradient,
} from './mood-graph-colors';

@Component({
  selector: 'app-mood-graph',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './mood-graph.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './mood-graph.component.scss',
})
export class MoodGraphComponent implements OnDestroy {
  entries = input.required<MoodEntry[]>();
  currentMonth = input.required<Date>();
  /** Which period the anchor date represents; drives the chart's day labels. */
  range = input<HistoryRange>('month');

  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');

  private chart: ReturnType<typeof lineChart> | null = null;
  private chartCleanup: (() => void) | null = null;
  private readonly gradientId = createMoodGraphGradientId();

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

  ngOnDestroy() {
    this.destroyChart();
  }

  private destroyChart(): void {
    this.chartCleanup?.();
    this.chartCleanup = null;
    this.chart?.destroy();
    this.chart = null;
    removeMoodGraphGradient(this.chartContainer()?.nativeElement, this.gradientId);
  }

  private renderChart() {
    this.destroyChart();
    const container = this.chartContainer()?.nativeElement;
    if (!container) return;

    const labels = this.labels();
    const series = this.seriesData();
    const isYear = this.range() === 'year';

    if (series.every((v) => v === null)) return;

    const chart = lineChart(
      container,
      { labels, series: [series] },
      {
        low: MOOD_GRAPH_LOW,
        high: MOOD_GRAPH_HIGH,
        showArea: true,
        showPoint: true,
        fullWidth: true,
        chartPadding: MOOD_GRAPH_CHART_PADDING,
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
          ticks: [...MOOD_GRAPH_Y_TICKS],
          labelInterpolationFnc: (value: MoodScore) => {
            if (value >= 1 && value <= 5) return MOOD_SCALE[value].icon;
            return null;
          },
        },
      },
    );
    this.chart = chart;

    const colors = this.graphPoints().map((point) => MOOD_SCALE[point.score].color);
    const applyColors = () => applyMoodGraphColors(container, colors, this.gradientId);
    applyColors();
    // Keep the coloring when Chartist re-renders in place (resize/fonts).
    chart.on('mount', applyColors);
    this.chartCleanup = () => chart.off('mount', applyColors);
  }

  getAverageColor(): string {
    return moodColorForAverage(this.averageScore());
  }
}
