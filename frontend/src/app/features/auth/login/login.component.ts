import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '@core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  protected readonly tokenDraft = signal('');

  protected onTokenInput(event: Event): void {
    this.tokenDraft.set((event.target as HTMLInputElement).value);
    if (this.auth.error()) this.auth.clearError();
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const ok = await this.auth.login(this.tokenDraft());
    if (!ok) return;

    this.tokenDraft.set('');
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const target = this.isSafeReturnUrl(returnUrl) ? returnUrl! : '/log';
    await this.router.navigateByUrl(target);
  }

  private isSafeReturnUrl(url: string | null): boolean {
    return url !== null && url.startsWith('/') && !url.startsWith('//');
  }
}
