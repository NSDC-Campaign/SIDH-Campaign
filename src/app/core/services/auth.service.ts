import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';
import {
  ApiResponse,
  AuthResult,
  ChangePasswordRequest,
  CurrentUser,
  ForgotPasswordRequest,
  LoginRequest,
  ResetPasswordRequest,
} from '../models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(TokenStorageService);
  private readonly router = inject(Router);

  private readonly baseUrl = `${environment.apiBaseUrl}/auth`;

  /** Reactive current-user state, seeded from storage on startup. */
  private readonly currentUserSignal = signal<CurrentUser | null>(this.storage.getUser());
  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);

  login(request: LoginRequest): Observable<ApiResponse<AuthResult>> {
    return this.http
      .post<ApiResponse<AuthResult>>(`${this.baseUrl}/login`, request)
      .pipe(tap((res) => this.handleAuthResult(res)));
  }

  /** Called by the auth interceptor to obtain a fresh access token. */
  refreshToken(refreshToken: string): Observable<ApiResponse<AuthResult>> {
    return this.http
      .post<ApiResponse<AuthResult>>(`${this.baseUrl}/refresh-token`, { refreshToken })
      .pipe(tap((res) => this.handleAuthResult(res)));
  }

  /** Notifies the API then clears the local session regardless of the outcome. */
  logout(): void {
    const refreshToken = this.storage.getRefreshToken();
    const finish = () => {
      this.clearSession();
      this.router.navigate(['/login']);
    };
    if (refreshToken) {
      this.http
        .post<ApiResponse<string>>(`${this.baseUrl}/logout`, { refreshToken })
        .subscribe({ next: finish, error: finish });
    } else {
      finish();
    }
  }

  changePassword(request: ChangePasswordRequest): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/change-password`, request);
  }

  forgotPassword(request: ForgotPasswordRequest): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/forgot-password`, request);
  }

  resetPassword(request: ResetPasswordRequest): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/reset-password`, request);
  }

  /** Clears local session state without hitting the API (used by the interceptor). */
  clearSession(): void {
    this.storage.clear();
    this.currentUserSignal.set(null);
  }

  /**
   * Ends a session the server has already rejected: clears local state and sends
   * the user to the login page. Unlike <see cref="logout"/> there is no API call —
   * the token that would authorise it is the one that just expired.
   *
   * The current URL travels as returnUrl so signing back in resumes where they
   * were, and `expired=1` lets the login page say why they are there rather than
   * appearing to have lost a click.
   */
  forceLogout(): void {
    const returnUrl = this.router.url;
    this.clearSession();

    // Already on (or heading to) the login page — nothing to announce, and
    // re-navigating would overwrite a returnUrl captured from a real page.
    if (returnUrl.startsWith('/login')) return;

    this.router.navigate(['/login'], { queryParams: { returnUrl, expired: 1 } });
  }

  private handleAuthResult(res: ApiResponse<AuthResult>): void {
    if (res.success && res.data) {
      this.storage.saveSession(res.data);
      this.currentUserSignal.set(this.storage.getUser());
    }
  }
}
