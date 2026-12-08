import {
  Component,
  computed,
  input,
  ElementRef,
  viewChild,
  AfterViewInit,
  OnDestroy,
  effect,
  inject,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MoodEntry, MOOD_SCALE } from '../../../core/data/mood.model';
import { lineChart } from 'chartist';

interface GraphPoint {
  day: number;
  score: number;
  timestamp: number;
}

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

  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');

  private chart: any = null;

  protected readonly MOOD_SCALE = MOOD_SCALE;

  protected chartData = computed(() => {
    const month = this.currentMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const series: (number | null)[] = [];
    const labels: string[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const startOfDay = new Date(year, monthIndex, day, 0, 0, 0, 0).getTime();
      const endOfDay = startOfDay + 86400000;
      const dayEntries = this.entries().filter(
        (e) => e.timestamp >= startOfDay && e.timestamp < endOfDay,
      );

      labels.push(String(day));
      series.push(dayEntries.length > 0 ? dayEntries[dayEntries.length - 1].score : null);
    }

    // Find first and last logged day
    let firstIndex = series.findIndex((s) => s !== null);
    let lastIndex = -1;
    for (let i = series.length - 1; i >= 0; i--) {
      if (series[i] !== null) {
        lastIndex = i;
        break;
      }
    }

    if (firstIndex === -1) return { series: [], labels: [] };

    // Slice arrays to only include the range with data
    return {
      series: series.slice(firstIndex, lastIndex + 1),
      labels: labels.slice(firstIndex, lastIndex + 1),
    };
  });

  protected seriesData = computed(() => this.chartData().series);
  protected labels = computed(() => this.chartData().labels);

  protected graphPoints = computed<GraphPoint[]>(() => {
    const month = this.currentMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const points: GraphPoint[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const startOfDay = new Date(year, monthIndex, day, 0, 0, 0, 0).getTime();
      const endOfDay = startOfDay + 86400000;
      const dayEntries = this.entries().filter(
        (e) => e.timestamp >= startOfDay && e.timestamp < endOfDay,
      );
      if (dayEntries.length > 0) {
        const latest = dayEntries[dayEntries.length - 1];
        points.push({ day, score: latest.score, timestamp: latest.timestamp });
      }
    }
    return points;
  });

  protected averageScore = computed(() => {
    const pts = this.graphPoints();
    if (pts.length === 0) return 0;
    return pts.reduce((s, p) => s + p.score, 0) / pts.length;
  });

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
    if (container) {
      container.innerHTML = '';
    }
    this.chart = null;
  }

  private renderChart() {
    const container = this.chartContainer()?.nativeElement;
    if (!container) return;

    container.innerHTML = '';

    const labels = this.labels();
    const series = this.seriesData();

    if (series.every((v) => v === null)) return;

    this.chart = lineChart(
      container,
      {
        labels,
        series: [series],
      },
      {
        low: 0.5,
        high: 5.5,
        showArea: true,
        showPoint: true,
        fullWidth: true,
        chartPadding: { top: 10, right: 20, bottom: 0, left: 0 },
        lineSmooth: false,
        axisX: {
          showLabel: true,
          showGrid: false,
          // Use index to show first, middle, and last label of the actual data range
          labelInterpolationFnc: (value: string) => value,
        },
        axisY: {
          showLabel: true,
          showGrid: true,
          ticks: [1, 2, 3, 4, 5],
          labelInterpolationFnc: (value: number) => {
            if (value >= 1 && value <= 5) {
              return MOOD_SCALE[value as 1 | 2 | 3 | 4 | 5].emoji;
            }
            return null;
          },
        },
      },
    );

    this.chart.on('draw', (data: any) => {
      if (data.type === 'point') {
        const idx = data.index;
        const score = series[idx];
        if (score !== null && score !== undefined) {
          const color = MOOD_SCALE[score as 1 | 2 | 3 | 4 | 5].color;
          data.element.attr({
            style: `stroke: ${color}`,
          });
        }
      }
    });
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
