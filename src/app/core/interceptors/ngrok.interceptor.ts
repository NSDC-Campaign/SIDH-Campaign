import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Adds the `ngrok-skip-browser-warning` header to every request so an ngrok
 * tunnel returns the real API response instead of its browser-warning
 * interstitial HTML page.
 */
export const ngrokInterceptor: HttpInterceptorFn = (req, next) => {
  const withHeader = req.clone({
    setHeaders: { 'ngrok-skip-browser-warning': 'true' },
  });
  return next(withHeader);
};
