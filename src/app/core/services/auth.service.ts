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
  MfaSetupConfirm,
  MfaSetupStart,
  MfaStatus,
  PendingMfa,
  ResetPasswordRequest,
} from '../models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(TokenStorageService);
  private readonly router = inject(Router);

  private readonly baseUrl = `${environment.apiBaseUrl}/auth`;

  /**
   * Reactive current-user state, seeded from storage on startup. A session left unused past the idle timeout (the
   * site reopened the next day) is cleared first, so the guard sends the user to sign in straight away.
   */
  private readonly currentUserSignal = signal<CurrentUser | null>(this.initialUser());
  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);

  /**
   * The sign-in that is waiting on a second step, if any. Held in memory only: it holds
   * a token that is useful for a few minutes and must never reach storage or the URL.
   */
  private readonly pendingMfaSignal = signal<PendingMfa | null>(null);
  readonly pendingMfa = this.pendingMfaSignal.asReadonly();

  login(request: LoginRequest): Observable<ApiResponse<AuthResult>> {
    return this.http.post<ApiResponse<AuthResult>>(`${this.baseUrl}/login`, request).pipe(
      tap((res) => {
        this.handleAuthResult(res);
        this.trackPendingMfa(res);
      }),
    );
  }

  // ---------------------------------------------------- Two-step verification

  /** Second sign-in step: the challenge token from the password step plus a code. */
  verifyMfa(mfaToken: string, code: string): Observable<ApiResponse<AuthResult>> {
    return this.http
      .post<ApiResponse<AuthResult>>(`${this.baseUrl}/mfa/challenge/verify`, { mfaToken, code })
      .pipe(tap((res) => this.handleAuthResult(res)));
  }

  /** Enrolment that is part of signing in (the role requires it). */
  mfaChallengeSetupStart(mfaToken: string): Observable<ApiResponse<MfaSetupStart>> {
    return this.http.post<ApiResponse<MfaSetupStart>>(`${this.baseUrl}/mfa/challenge/setup/start`, { mfaToken });
  }

  mfaChallengeSetupConfirm(mfaToken: string, code: string): Observable<ApiResponse<MfaSetupConfirm>> {
    return this.http
      .post<ApiResponse<MfaSetupConfirm>>(`${this.baseUrl}/mfa/challenge/setup/confirm`, { mfaToken, code })
      .pipe(
        tap((res) => {
          // Enrolling was the last step before a session: the response carries it.
          if (res.success && res.data?.login) {
            this.handleAuthResult({ success: true, message: res.message, data: res.data.login });
          }
        }),
      );
  }

  // For a signed-in user managing their own second factor.
  mfaStatus(): Observable<ApiResponse<MfaStatus>> {
    return this.http.get<ApiResponse<MfaStatus>>(`${this.baseUrl}/mfa/status`);
  }

  mfaSetupStart(): Observable<ApiResponse<MfaSetupStart>> {
    return this.http.post<ApiResponse<MfaSetupStart>>(`${this.baseUrl}/mfa/setup/start`, {});
  }

  mfaSetupConfirm(code: string): Observable<ApiResponse<MfaSetupConfirm>> {
    return this.http.post<ApiResponse<MfaSetupConfirm>>(`${this.baseUrl}/mfa/setup/confirm`, { code });
  }

  mfaDisable(password: string, code: string): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.baseUrl}/mfa/disable`, { password, code });
  }

  /** Abandons a half-finished sign-in (user went back, or the challenge expired). */
  clearPendingMfa(): void {
    this.pendingMfaSignal.set(null);
  }

  /** Called by the auth interceptor to obtain a fresh access token. */
  refreshToken(refreshToken: string): Observable<ApiResponse<AuthResult>> {
    return this.http
      .post<ApiResponse<AuthResult>>(`${this.baseUrl}/refresh-token`, { refreshToken })
      .pipe(tap((res) => this.handleAuthResult(res)));
  }

  /**
   * Signs out at once: clears the local session and opens the sign-in page, then tells the API in the background.
   * The API ends the session from the refresh token alone, so this neither needs a live access token nor waits on a
   * refresh, and a slow or unreachable server cannot hold the user on the page.
   */
  logout(): void {
    const refreshToken = this.storage.getRefreshToken();
    this.clearSession();
    this.router.navigate(['/login']);
    if (refreshToken) {
      this.http
        .post<ApiResponse<string>>(`${this.baseUrl}/logout`, { refreshToken })
        .subscribe({ error: () => undefined });
    }
  }

  private initialUser(): CurrentUser | null {
    if (this.storage.getUser() && this.storage.isIdleExpired()) {
      // The site reopened after the idle timeout: close the session here and on the server (in the background).
      const refreshToken = this.storage.getRefreshToken();
      this.storage.clear();
      if (refreshToken) {
        // After construction: the request passes through the auth interceptor, which injects this service.
        queueMicrotask(() =>
          this.http
            .post<ApiResponse<string>>(`${this.baseUrl}/logout`, { refreshToken })
            .subscribe({ error: () => undefined }),
        );
      }
      return null;
    }
    return this.storage.getUser();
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
   *
   * `closeOnServer` is for a session the front end ends itself (idle too long): the server has not refused it yet,
   * so it is closed there too, in the background, with the refresh token (the same call as {@link logout}).
   */
  forceLogout(options?: { closeOnServer?: boolean }): void {
    const returnUrl = this.router.url;
    const refreshToken = options?.closeOnServer ? this.storage.getRefreshToken() : null;
    this.clearSession();
    if (refreshToken) {
      this.http
        .post<ApiResponse<string>>(`${this.baseUrl}/logout`, { refreshToken })
        .subscribe({ error: () => undefined });
    }

    // Already on (or heading to) the login page — nothing to announce, and
    // re-navigating would overwrite a returnUrl captured from a real page.
    if (returnUrl.startsWith('/login')) return;

    this.router.navigate(['/login'], { queryParams: { returnUrl, expired: 1 } });
  }

  private handleAuthResult(res: ApiResponse<AuthResult>): void {
    // A session exists only when tokens were issued. A two-step challenge also arrives as
    // success with data, but with empty tokens; saving that would "sign in" a user the
    // server has not finished authenticating.
    if (res.success && res.data?.accessToken) {
      this.storage.saveSession(res.data);
      this.currentUserSignal.set(this.storage.getUser());
      this.pendingMfaSignal.set(null);
    }
  }

  private trackPendingMfa(res: ApiResponse<AuthResult>): void {
    const data = res.data;
    if (res.success && data?.mfaToken && (data.mfaRequired || data.mfaSetupRequired)) {
      this.pendingMfaSignal.set({
        token: data.mfaToken,
        userName: data.userName,
        mode: data.mfaRequired ? 'verify' : 'setup',
      });
    }
  }
}
