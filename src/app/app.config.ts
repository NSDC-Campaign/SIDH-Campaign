import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { ngrokInterceptor } from './core/interceptors/ngrok.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    // ngrok header first, then auth (bearer token) — both apply to every request.
    provideHttpClient(withFetch(), withInterceptors([ngrokInterceptor, authInterceptor])),
    // Chart.js (via ng2-charts) — used by the dashboard's polar-area charts.
    provideCharts(withDefaultRegisterables()),
  ]
};
