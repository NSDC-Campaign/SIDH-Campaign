import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

/**
 * Root routes. Each feature is a separate lazily-loaded chunk via loadChildren:
 *  - /dashboard        → dashboard feature bundle
 *  - everything else   → auth feature bundle (flat URLs: /login, /reset-password, …)
 *
 * The specific `dashboard` prefix is listed before the catch-all auth feature so
 * it matches first; the empty-path auth feature then handles the flat auth URLs.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
  },
  {
    path: 'campaigns',
    loadChildren: () => import('./features/campaigns/campaigns.routes').then((m) => m.CAMPAIGNS_ROUTES),
  },
  {
    path: 'forms',
    canActivate: [authGuard],
    loadComponent: () => import('./features/forms-admin/forms-admin-page').then((m) => m.FormsAdminPage),
    title: 'Forms · SIDH',
  },
  {
    path: 'candidates',
    canActivate: [authGuard],
    loadComponent: () => import('./features/candidates/candidates-page').then((m) => m.CandidatesPage),
    title: 'SIDH Candidates · SIDH',
  },
  {
    path: 'sms',
    loadChildren: () => import('./features/sms/sms.routes').then((m) => m.SMS_ROUTES),
  },
  {
    path: 'whatsapp',
    loadChildren: () => import('./features/whatsapp/whatsapp.routes').then((m) => m.WHATSAPP_ROUTES),
  },
  {
    // Public candidate form — the single generic renderer. No auth guard.
    path: 'form/:token',
    loadComponent: () => import('./features/form/form-render-page').then((m) => m.FormRenderPage),
    title: 'Form · SIDH',
  },
  {
    path: '',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
];
