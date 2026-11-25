import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, finalize, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { TokenStorageService } from '../services/token-storage.service';

// Endpoints that must never carry an Authorization header or trigger a refresh.
const ANONYMOUS_PATHS = [
  '/auth/login',
  '/auth/refresh-token',
  // Ends the session with the refresh token in the body, so it works (and returns at once) even after the access
  // token has run out; it must never wait on a refresh.
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  // The steps between the password and the session: authorised by a challenge token in
  // the body, so they must not carry (or be bounced by) a stale session header.
  '/auth/mfa/challenge',
];

/**
 * Outcome of the in-flight refresh, shared so a burst of 401s triggers only one
 * refresh call. Failure MUST be represented explicitly: parking requests on a
 * token-only subject means that when the refresh fails they wait for a value
 * that never comes — never emitting, never erroring — and any forkJoin they sit
 * in hangs forever behind a spinner.
 */
type RefreshOutcome = { status: 'ok'; token: string } | { status: 'failed' };

let isRefreshing = false;
const refreshOutcome$ = new BehaviorSubject<RefreshOutcome | null>(null);

/** Signed-in calls still running in this tab (a push in progress, a slow report): while any is, the session is in use. */
let callsInFlight = 0;

function isAnonymous(url: string): boolean {
  return ANONYMOUS_PATHS.some((path) => url.includes(path));
}

function withToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

/**
 * Attaches the Bearer token to API calls and transparently refreshes it once on
 * a 401, replaying the original request with the new token.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const storage = inject(TokenStorageService);
  const auth = inject(AuthService);

  const token = storage.getAccessToken();
  const signedIn = !!token && !isAnonymous(req.url);
  const authReq = signedIn ? withToken(req, token) : req;

  if (signedIn) {
    // Nothing has called the API for longer than the server's idle timeout, and nothing is running now: the server
    // would refuse this session, so go straight to sign-in instead of waiting on a refresh it will turn down.
    // Activity means calls, so a push sending chunk after chunk keeps the session alive however long it runs.
    if (callsInFlight === 0 && storage.isIdleExpired()) {
      auth.forceLogout({ closeOnServer: true });
      return throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Session expired', url: req.url }));
    }
    callsInFlight++;
    storage.touchActivity();
  }

  return next(authReq).pipe(
    catchError((error: unknown) => {
      const is401 = error instanceof HttpErrorResponse && error.status === 401;
      if (!is401 || isAnonymous(req.url)) {
        return throwError(() => error);
      }

      // No token was attached, so this 401 is not an expired session — it is an
      // endpoint refusing an anonymous caller. Signing the user out here would
      // bounce a candidate off a public form page to a login screen.
      if (!token) {
        return throwError(() => error);
      }

      if (!storage.getRefreshToken()) {
        // Nothing left to refresh with: the session is over.
        auth.forceLogout();
        return throwError(() => error);
      }

      if (isRefreshing) {
        // A refresh is already in flight — wait for its outcome, then either
        // replay this request or fail it. Failing matters: without it these
        // parked requests would hang silently for the life of the page.
        return refreshOutcome$.pipe(
          filter((outcome): outcome is RefreshOutcome => outcome !== null),
          take(1),
          switchMap((outcome) =>
            outcome.status === 'ok'
              ? next(withToken(req, outcome.token))
              : throwError(() => error),
          ),
        );
      }

      isRefreshing = true;
      refreshOutcome$.next(null);

      const failRefresh = (cause: unknown) => {
        isRefreshing = false;
        // Release everyone parked above BEFORE navigating, so no request is left
        // waiting on an outcome that will never be published.
        refreshOutcome$.next({ status: 'failed' });
        auth.forceLogout();
        return throwError(() => cause);
      };

      return auth.refreshToken(storage.getRefreshToken()!).pipe(
        switchMap((res) => {
          const newToken = res.success ? res.data?.accessToken ?? null : null;
          if (!newToken) {
            return failRefresh(error);
          }

          isRefreshing = false;
          refreshOutcome$.next({ status: 'ok', token: newToken });
          return next(withToken(req, newToken));
        }),
        catchError((refreshError: unknown) =>
          // Only a genuine refresh failure ends the session; an error thrown by
          // the replayed request must not be mistaken for one.
          isRefreshing ? failRefresh(refreshError) : throwError(() => refreshError),
        ),
      );
    }),
    // Finished, failed or cancelled, including any refresh and replay above: the call counted as activity until now.
    finalize(() => {
      if (!signedIn) return;
      callsInFlight = Math.max(0, callsInFlight - 1);
      if (storage.getAccessToken()) storage.touchActivity();
    }),
  );
};
