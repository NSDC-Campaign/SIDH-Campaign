import { PLATFORM_ID, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AccessInfo, AccessPolicy, ApiResponse } from '../models/auth.models';
import { AuthService } from './auth.service';

/**
 * What the signed-in user may do, as decided by the API (GET /auth/access).
 *
 * This only decides what to SHOW. The API enforces every policy on every call, so hiding a
 * button here is a courtesy, never the protection. That is why it fails open: until the answer
 * arrives, or if it cannot be fetched, everything is shown and the API refuses what it must
 * (with a clear message). Hiding too much on a hiccup would be worse than showing too much.
 */
@Injectable({ providedIn: 'root' })
export class AccessService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly policies = signal<Record<string, boolean> | null>(null);
  private inFlight: Promise<void> | null = null;
  private requestedFor: number | null = null;

  constructor() {
    // A different user, or a refreshed session (roles may have changed), means a new answer.
    effect(() => {
      const user = this.auth.currentUser();
      untracked(() => {
        // A route guard may already have asked for this very user a moment ago; do not ask twice.
        if (user && this.inFlight && this.requestedFor === user.userId && this.policies() === null) return;

        this.policies.set(null);
        this.inFlight = null;
        if (user) void this.ensureLoaded();
      });
    });
  }

  /**
   * True when the user may use the policy; also true while the answer is not known yet, except for managing users:
   * few people may, so that link appears only once the API has said yes.
   */
  can(policy: AccessPolicy): boolean {
    const known = this.policies();
    if (policy === 'UserManagement') return known?.[policy] === true;
    return known === null || known[policy] !== false;
  }

  /** Resolves once the answer is known, or the attempt to get it has failed (never rejects). */
  ensureLoaded(): Promise<void> {
    if (!this.isBrowser || !this.auth.isAuthenticated() || this.policies() !== null) {
      return Promise.resolve();
    }

    if (this.inFlight) return this.inFlight;

    this.requestedFor = this.auth.currentUser()?.userId ?? null;
    const request: Promise<void> = firstValueFrom(this.http.get<ApiResponse<AccessInfo>>(`${environment.apiBaseUrl}/auth/access`))
      .then((res) => {
        // An answer for a user who has since signed out or been replaced must not be applied.
        if (this.inFlight === request && res.success && res.data?.policies) this.policies.set(res.data.policies);
      })
      .catch(() => {
        // Fail open: see the class comment.
      });

    this.inFlight = request;
    return request;
  }
}
