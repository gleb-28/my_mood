import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  output,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ModalComponent } from '@shared/ui/modal/modal.component';
import { HistoryPeriodOption, HistoryRange } from '@features/history/data/history.models';

/**
 * Modal listing every period of the active range that has entries (plus the active
 * period itself). Tapping an item emits `selected` with its normalized anchor date.
 */
@Component({
  selector: 'app-period-picker',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './period-picker.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './period-picker.component.scss',
})
export class PeriodPickerComponent implements OnDestroy {
  readonly open = input(false);
  readonly range = input.required<HistoryRange>();
  readonly options = input.required<readonly HistoryPeriodOption[]>();
  /** Canonical key of the currently viewed period, highlighted in the list. */
  readonly selectedKey = input<string>('');

  readonly selected = output<Date>();
  readonly closed = output<void>();

  protected readonly heading = computed(() => `jump to ${this.range()}`);
  protected readonly emptyText = computed(() => `no ${this.range()}s with entries yet.`);

  /** The scrollable list in this component's template, queried once the modal mounts it. */
  private readonly periodList = viewChild<ElementRef<HTMLElement>>('periodList');

  private scrollTimer: ReturnType<typeof setTimeout> | null = null;
  private scrollRun = 0;

  constructor() {
    // Center the active period in the scrollable list whenever the picker opens.
    effect((onCleanup) => {
      if (!this.open()) return;
      const key = this.selectedKey();
      const run = ++this.scrollRun;
      this.clearScrollTimer();
      this.scheduleScroll(run, key, 0);

      onCleanup(() => {
        if (this.scrollRun === run) this.scrollRun++;
        this.clearScrollTimer();
      });
    });
  }

  protected close(): void {
    this.cancelPendingScroll();
    this.closed.emit();
  }

  protected choose(option: HistoryPeriodOption): void {
    this.selected.emit(option.date);
  }

  ngOnDestroy(): void {
    this.cancelPendingScroll();
  }

  private scheduleScroll(run: number, key: string, attempt: number): void {
    this.clearScrollTimer();
    this.scrollTimer = setTimeout(
      () => {
        this.scrollTimer = null;
        this.scrollToSelected(run, key, attempt);
      },
      attempt === 0 ? 0 : 16,
    );
  }

  /** Wait for the mounted overlay list, then center + focus the active option. */
  private scrollToSelected(run: number, key: string, attempt: number): void {
    if (run !== this.scrollRun || !this.open()) return;

    const list = this.periodList()?.nativeElement;
    const item = list?.querySelector<HTMLElement>(`[data-period-key="${key}"]`);

    if (!list || !item || list.clientHeight === 0 || item.getClientRects().length === 0) {
      if (attempt < 30) {
        this.scheduleScroll(run, key, attempt + 1);
      }
      return;
    }

    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    list.scrollTop += itemRect.top - listRect.top - (list.clientHeight - itemRect.height) / 2;
    item.focus({ preventScroll: true });
  }

  private clearScrollTimer(): void {
    if (this.scrollTimer !== null) {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = null;
    }
  }

  private cancelPendingScroll(): void {
    this.scrollRun++;
    this.clearScrollTimer();
  }
}
