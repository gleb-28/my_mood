import { Component, DOCUMENT, computed, effect, inject, input, output } from '@angular/core';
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
  styleUrl: './period-picker.component.scss',
})
export class PeriodPickerComponent {
  readonly open = input(false);
  readonly range = input.required<HistoryRange>();
  readonly options = input.required<readonly HistoryPeriodOption[]>();
  /** Canonical key of the currently viewed period, highlighted in the list. */
  readonly selectedKey = input<string>('');

  readonly selected = output<Date>();
  readonly closed = output<void>();

  private readonly document = inject(DOCUMENT);

  protected readonly heading = computed(() => `jump to ${this.range()}`);
  protected readonly emptyText = computed(() => `no ${this.range()}s with entries yet.`);

  constructor() {
    // Center the active period in the scrollable list whenever the picker opens.
    effect(() => {
      if (!this.open()) return;
      const key = this.selectedKey();
      // Wait a frame so the CDK overlay content is mounted and laid out.
      setTimeout(() => this.scrollToSelected(key));
    });
  }

  protected close(): void {
    this.closed.emit();
  }

  protected choose(option: HistoryPeriodOption): void {
    this.selected.emit(option.date);
  }

  /** Wait for the mounted overlay list, then center + focus the active option. */
  private scrollToSelected(key: string, attempt = 0): void {
    if (!this.open()) return;

    // Query the mounted overlay content — the projected nodes are only attached
    // (and measurable) once the CDK dialog has rendered.
    const list = this.document.querySelector<HTMLElement>(
      '.cdk-overlay-container .period-picker-list',
    );
    const item = list?.querySelector<HTMLElement>(`[data-period-key="${key}"]`);

    if (!list || !item || list.clientHeight === 0 || item.getClientRects().length === 0) {
      if (attempt < 30) {
        setTimeout(() => this.scrollToSelected(key, attempt + 1), 16);
      }
      return;
    }

    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    list.scrollTop += itemRect.top - listRect.top - (list.clientHeight - itemRect.height) / 2;
    item.focus({ preventScroll: true });
  }
}
