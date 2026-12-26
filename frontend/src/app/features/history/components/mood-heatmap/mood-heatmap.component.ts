import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { MOOD_SCALE, MoodScore } from '@features/moods/data/mood.models';
import { CalendarDay, HeatmapCell, HeatmapLayout, YearHeatmap } from '../../data/history.models';

interface VerticalHeatmapRow {
  day: number;
  cells: (HeatmapCell | null)[];
}

interface VerticalHeatmap {
  months: string[];
  rows: VerticalHeatmapRow[];
}

/**
 * Dumb year mood heatmap with two layouts:
 * - `weeks`: GitHub-style calendar where columns are weeks and rows are weekdays.
 * - `months`: vertical grid where columns are months and rows are dates (1–31).
 * Each cell is a day colored by its mood score.
 */
@Component({
  selector: 'app-mood-heatmap',
  standalone: true,
  templateUrl: './mood-heatmap.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './mood-heatmap.component.scss',
})
export class MoodHeatmapComponent {
  readonly data = input.required<YearHeatmap>();
  readonly layout = input<HeatmapLayout>('weeks');
  readonly isFutureDate = input<(date: Date | null) => boolean>(() => false);

  readonly dayClick = output<CalendarDay>();

  private scrollContainer = viewChild<ElementRef<HTMLDivElement>>('heatmapScroll');

  protected readonly MOOD_SCALE = MOOD_SCALE;
  protected readonly scores = [1, 2, 3, 4, 5] as const;

  private heatmapYear = computed(() => this.data().days[0]?.date.getFullYear());

  /** On open (and when switching back to weeks), scroll the horizontal grid to today. */
  private scrollToTodayEffect = afterRenderEffect(() => {
    const layout = this.layout();
    void this.heatmapYear();
    const container = this.scrollContainer()?.nativeElement;
    if (!container || layout !== 'weeks') return;

    const todayCell = container.querySelector<HTMLElement>('.heatmap-cell.today');
    if (!todayCell) {
      container.scrollLeft = container.scrollWidth;
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const cellRect = todayCell.getBoundingClientRect();
    const padding = 8;
    const delta = cellRect.right - (containerRect.right - padding);
    container.scrollLeft = Math.max(0, container.scrollLeft + delta);
  });

  protected vertical = computed<VerticalHeatmap>(() => {
    const days = this.data().days;
    const year = days[0]?.date.getFullYear() ?? new Date().getFullYear();
    const months = Array.from({ length: 12 }, (_, month) =>
      new Date(year, month, 1).toLocaleDateString(undefined, { month: 'short' }),
    );

    const byMonthDay = new Map<string, HeatmapCell>();
    for (const day of days) {
      byMonthDay.set(`${day.date.getMonth()}-${day.date.getDate()}`, day);
    }

    const rows: VerticalHeatmapRow[] = Array.from({ length: 31 }, (_, rowIndex) => {
      const dayNumber = rowIndex + 1;
      return {
        day: dayNumber,
        cells: Array.from(
          { length: 12 },
          (_, month) => byMonthDay.get(`${month}-${dayNumber}`) ?? null,
        ),
      };
    });

    return { months, rows };
  });

  protected cellTitle(cell: HeatmapCell): string {
    const date = cell.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    if (!cell.moodScore) return `${date} · no mood`;
    return `${date} · ${MOOD_SCALE[cell.moodScore].label}`;
  }

  protected moodColor(score: MoodScore): string {
    return MOOD_SCALE[score].color;
  }

  protected moodLabel(score: MoodScore): string {
    return MOOD_SCALE[score].label;
  }

  protected cellColor(cell: HeatmapCell): string | null {
    return cell.moodScore ? MOOD_SCALE[cell.moodScore].color : null;
  }

  protected onCellClick(cell: HeatmapCell): void {
    this.dayClick.emit({ ...cell });
  }
}
