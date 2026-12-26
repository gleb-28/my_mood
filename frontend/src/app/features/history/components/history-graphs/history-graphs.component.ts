import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { MoodEntry } from '@features/moods/data/mood.models';
import { HistoryRange } from '../../data/history.models';
import { ScaleMetric } from '@features/scale-metrics/data/scale-metrics.models';
import { MoodGraphComponent } from '@features/moods/mood-graph/mood-graph.component';
import { ScaleMetricGraphComponent } from '@features/scale-metrics/scale-metric-graph/scale-metric-graph.component';
import { MonthlyMoodBarGraphComponent } from '../monthly-mood-bar-graph/monthly-mood-bar-graph.component';
import { WeekdayMoodBarGraphComponent } from '../weekday-mood-bar-graph/weekday-mood-bar-graph.component';
import { AccordionComponent } from '@shared/ui/accordion/accordion.component';

/**
 * Dumb graphs block: the main mood graph plus one collapsible scale-metric graph per
 * configured scale metric. Expansion state comes from the parent (live in HistoryState).
 */
@Component({
  selector: 'app-history-graphs',
  standalone: true,
  imports: [
    MoodGraphComponent,
    ScaleMetricGraphComponent,
    MonthlyMoodBarGraphComponent,
    WeekdayMoodBarGraphComponent,
    AccordionComponent,
  ],
  templateUrl: './history-graphs.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './history-graphs.component.scss',
})
export class HistoryGraphsComponent {
  /** Entries of the displayed period (week / month / year), shared by all graphs. */
  readonly entries = input.required<MoodEntry[]>();
  readonly currentMonth = input.required<Date>();
  readonly range = input<HistoryRange>('month');
  readonly scaleMetrics = input<ScaleMetric[]>([]);
  readonly expanded = input<Record<string, boolean>>({});

  readonly toggleGraph = output<string>();
}
