import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { TokenStorageService } from '../services/token-storage.service';

// Endpoints that must never carry an Authorization header or trigger a refresh.
const ANONYMOUS_PATHS = ['/auth/login', '/auth/refresh-token', '/auth/forgot-password', '/auth/reset-password'];

// Shared across requests so a burst of 401s triggers only one refresh call.
let isRefreshing = false;
const refreshedToken$ = new BehaviorSubject<string | null>(null);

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
  const authReq = token && !isAnonymous(req.url) ? withToken(req, token) : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      const is401 = error instanceof HttpErrorResponse && error.status === 401;
      if (!is401 || isAnonymous(req.url) || !storage.getRefreshToken()) {
        return throwError(() => error);
      }

      if (isRefreshing) {
        // A refresh is already in flight — wait for it, then replay.
        return refreshedToken$.pipe(
          filter((t): t is string => t !== null),
          take(1),
          switchMap((newToken) => next(withToken(req, newToken))),
        );
      }

      isRefreshing = true;
      refreshedToken$.next(null);

      return auth.refreshToken(storage.getRefreshToken()!).pipe(
        switchMap((res) => {
          isRefreshing = false;
          const newToken = res.success ? res.data?.accessToken ?? null : null;
          if (!newToken) {
            auth.clearSession();
            return throwError(() => error);
          }
          refreshedToken$.next(newToken);
          return next(withToken(req, newToken));
        }),
        catchError((refreshError: unknown) => {
          isRefreshing = false;
          auth.clearSession();
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
