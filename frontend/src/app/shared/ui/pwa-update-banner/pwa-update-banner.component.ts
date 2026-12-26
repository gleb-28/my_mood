import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-pwa-update-banner',
  imports: [],
  templateUrl: './pwa-update-banner.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './pwa-update-banner.component.scss',
})
export class PwaUpdateBannerComponent {
  show = input.required<boolean>();
  update = output<void>();
  dismiss = output<void>();
}
