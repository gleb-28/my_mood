import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { LocalStorageService } from './local-storage.service';

/** localStorage key for the device-local auth token (never synced or backed up). */
const AUTH_TOKEN_KEY = 'my_mood_auth_token';

/**
 * Single-token authentication for the whole app.
 *
 * The token is the separate `AUTH_TOKEN` configured in the backend `.env`
 * (distinct from the sync `API_KEY`) and is verified against
 * `GET /api/auth/verify`. Once accepted it is cached in `localStorage` so the
 * app can keep working offline; the token is never bundled or synced.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private storage = inject(LocalStorageService);

  /** False in the frontend-only build, which has no login gate. */
  readonly enabled = environment.authEnabled;

  private _token = signal<string | null>(this.enabled ? this.loadStoredToken() : null);
  private _error = signal<string | null>(null);
  private _verifying = signal(false);

  readonly token = this._token.asReadonly();
  readonly isAuthenticated = computed(() => !this.enabled || this._token() !== null);
  readonly error = this._error.asReadonly();
  readonly verifying = this._verifying.asReadonly();

  /** Verifies a token with the backend and stores it only when accepted. */
  async login(rawToken: string): Promise<boolean> {
    if (!this.enabled) return true;

    const token = rawToken.trim();
    if (!token) {
      this._error.set('enter your auth token');
      return false;
    }
    if (this._verifying()) return false;

    this._verifying.set(true);
    this._error.set(null);

    try {
      let response: Response;
      try {
        response = await fetch('/api/auth/verify', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        });
      } catch {
        this._error.set('could not reach the server');
        return false;
      }

      if (response.status === 401 || response.status === 403) {
        this._error.set('invalid auth token');
        return false;
      }
      if (!response.ok) {
        this._error.set(`could not verify token (http ${response.status})`);
        return false;
      }

      this.storage.setString(AUTH_TOKEN_KEY, token);
      this._token.set(token);
      this._error.set(null);
      return true;
    } finally {
      this._verifying.set(false);
    }
  }

  /** Locks the app and forgets the stored token; local data stays intact. */
  logout(): void {
    if (!this.enabled) return;

    this.storage.remove(AUTH_TOKEN_KEY);
    this._token.set(null);
    this._error.set(null);
  }

  /** Clears the last login error (e.g. while the user edits the input). */
  clearError(): void {
    this._error.set(null);
  }

  private loadStoredToken(): string | null {
    const stored = this.storage.getString(AUTH_TOKEN_KEY)?.trim();
    return stored ? stored : null;
  }
}
