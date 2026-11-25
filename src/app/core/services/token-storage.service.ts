import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AuthResult, CurrentUser } from '../models/auth.models';

const ACCESS_TOKEN_KEY = 'sidh.accessToken';
const REFRESH_TOKEN_KEY = 'sidh.refreshToken';
const EXPIRES_AT_KEY = 'sidh.accessTokenExpiresAt';
const USER_KEY = 'sidh.user';
// When this browser last called the API, and how long the server lets a session sit unused. Shared by every tab
// (localStorage), so a push running in one tab keeps the others signed in too.
const LAST_ACTIVITY_KEY = 'sidh.lastApiActivity';
const IDLE_MINUTES_KEY = 'sidh.idleTimeoutMinutes';
const DEFAULT_IDLE_MINUTES = 60;

/**
 * Thin wrapper over localStorage that is safe to call during server-side
 * rendering (localStorage is unavailable on the server, so every access is
 * guarded by an isPlatformBrowser check and no-ops on the server).
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  saveSession(result: AuthResult): void {
    if (!this.isBrowser) return;
    const user: CurrentUser = {
      userId: result.userId,
      userName: result.userName,
      fullName: result.fullName,
      email: result.email,
      roles: result.roles ?? [],
    };
    localStorage.setItem(ACCESS_TOKEN_KEY, result.accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, result.refreshToken);
    localStorage.setItem(EXPIRES_AT_KEY, result.accessTokenExpiresAt);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (result.idleTimeoutMinutes && result.idleTimeoutMinutes > 0) {
      localStorage.setItem(IDLE_MINUTES_KEY, String(result.idleTimeoutMinutes));
    }
    this.touchActivity();
  }

  /** Records that the API was just called (a request sent or finished). */
  touchActivity(): void {
    if (!this.isBrowser) return;
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
  }

  /**
   * True when nothing in this browser has called the API for longer than the server's idle timeout, so the server
   * would refuse the session anyway. False when there is no record yet (a session from before this was tracked):
   * then the server decides.
   */
  isIdleExpired(): boolean {
    if (!this.isBrowser) return false;
    const last = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    if (!last) return false;
    const minutes = Number(localStorage.getItem(IDLE_MINUTES_KEY)) || DEFAULT_IDLE_MINUTES;
    return Date.now() - last > minutes * 60_000;
  }

  getAccessToken(): string | null {
    return this.isBrowser ? localStorage.getItem(ACCESS_TOKEN_KEY) : null;
  }

  getRefreshToken(): string | null {
    return this.isBrowser ? localStorage.getItem(REFRESH_TOKEN_KEY) : null;
  }

  getUser(): CurrentUser | null {
    if (!this.isBrowser) return null;
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as CurrentUser;
    } catch {
      return null;
    }
  }

  clear(): void {
    if (!this.isBrowser) return;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(EXPIRES_AT_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
  }
}
