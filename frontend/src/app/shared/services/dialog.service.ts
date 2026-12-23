import { DOCUMENT } from '@angular/common';
import {
  ApplicationRef,
  ComponentRef,
  EnvironmentInjector,
  Injectable,
  OnDestroy,
  createComponent,
  inject,
} from '@angular/core';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';

/** Opens confirmation prompts through the app's CDK-backed modal. */
@Injectable({ providedIn: 'root' })
export class DialogService implements OnDestroy {
  private readonly appRef = inject(ApplicationRef);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly document = inject(DOCUMENT);
  private readonly activeRefs = new Set<ComponentRef<ConfirmDialogComponent>>();
  private readonly pendingResolvers = new Map<
    ComponentRef<ConfirmDialogComponent>,
    (confirmed: boolean) => void
  >();

  confirm(data: ConfirmDialogData): Promise<boolean> {
    const ref = createComponent(ConfirmDialogComponent, {
      environmentInjector: this.environmentInjector,
    });
    ref.setInput('data', data);

    const host = ref.location.nativeElement as HTMLElement;
    this.document.body.appendChild(host);
    this.appRef.attachView(ref.hostView);
    this.activeRefs.add(ref);

    return new Promise<boolean>((resolve) => {
      this.pendingResolvers.set(ref, resolve);
      ref.instance.answered.subscribe((confirmed) => this.finish(ref, confirmed));
      ref.changeDetectorRef.detectChanges();
    });
  }

  ngOnDestroy(): void {
    for (const ref of [...this.activeRefs]) {
      this.finish(ref, false);
    }
  }

  private finish(ref: ComponentRef<ConfirmDialogComponent>, confirmed: boolean): void {
    if (!this.activeRefs.delete(ref)) return;

    const resolve = this.pendingResolvers.get(ref);
    this.pendingResolvers.delete(ref);

    const host = ref.location.nativeElement as HTMLElement;
    this.appRef.detachView(ref.hostView);
    ref.destroy();
    host.remove();
    resolve?.(confirmed);
  }
}
