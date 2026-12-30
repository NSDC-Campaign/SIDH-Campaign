import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { requireAccess } from './core/guards/access.guard';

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
    canActivate: [authGuard, requireAccess('Reporting')],
    loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
  },
  {
    // Campaign analytics: KPIs and charts across states and channels. Aggregated counts only, like the dashboard.
    path: 'analytics',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/analytics/analytics-page').then((m) => m.AnalyticsPage),
    title: 'Analytics · SIDH',
  },
  {
    path: 'campaigns',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadChildren: () => import('./features/campaigns/campaigns.routes').then((m) => m.CAMPAIGNS_ROUTES),
  },
  {
    // Admin rendered preview of a form template — same renderer chrome as the
    // candidate page, but loaded by file name and without submission.
    path: 'forms/preview/:file',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/form/form-preview-page').then((m) => m.FormPreviewPage),
    title: 'Form preview · SIDH',
  },
  {
    path: 'forms',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/forms-admin/forms-admin-page').then((m) => m.FormsAdminPage),
    title: 'Forms · SIDH',
  },
  {
    // People by what happened to them (skipped, sent to, answered ...): reference IDs and states only, view only.
    path: 'candidates',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/candidates/candidates-page').then((m) => m.CandidatesPage),
    title: 'Candidates · SIDH',
  },
  {
    // The full privacy notice. Public on purpose: candidates read it from the link on their form.
    path: 'privacy',
    loadComponent: () => import('./features/privacy/privacy-notice-page').then((m) => m.PrivacyNoticePage),
    title: 'Privacy notice · SIDH',
  },
  {
    // The do-not-contact list: seeing it needs reporting access; changing it needs campaign access (enforced by the API, hidden in the page).
    path: 'do-not-contact',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/suppressions/suppressions-page').then((m) => m.SuppressionsPage),
    title: 'Do-not-contact list · SIDH',
  },
  {
    // Numbers to fix (wrong-number flags): seeing it needs reporting access; clearing needs campaign access (enforced by the API, hidden in the page).
    path: 'numbers-to-fix',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/number-flags/numbers-to-fix-page').then((m) => m.NumbersToFixPage),
    title: 'Numbers to fix · SIDH',
  },
  {
    // How often one person has been contacted, per channel and campaign. A read of personal data, so it needs reporting access (enforced by the API, which also audits each look-up).
    path: 'contact-history',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/contact-history/contact-history-page').then((m) => m.ContactHistoryPage),
    title: 'Contact history · SIDH',
  },
  {
    // The nightly copy of NSDC's certified candidates: counts and recent runs only. "Sync now" needs candidate access (enforced by the API, hidden in the page).
    path: 'candidate-sync',
    canActivate: [authGuard, requireAccess('Reporting')],
    loadComponent: () => import('./features/candidate-sync/candidate-sync-page').then((m) => m.CandidateSyncPage),
    title: 'Candidate data sync · SIDH',
  },
  {
    // Staff accounts and their roles: administrators only (enforced by the API).
    path: 'users',
    canActivate: [authGuard, requireAccess('UserManagement')],
    loadComponent: () => import('./features/users/users-page').then((m) => m.UsersPage),
    title: 'Users · SIDH',
  },
  {
    // Where a signed-in user lands when the role they hold may not use the section they opened.
    path: 'no-access',
    canActivate: [authGuard],
    loadComponent: () => import('./features/no-access/no-access-page').then((m) => m.NoAccessPage),
    title: 'No access · SIDH',
  },
  // These SMS and WhatsApp feature pages were switched off when those channels ran outside this app, so these
  // routes are disabled here. The features are intentionally kept in the codebase
  // (not deleted) — re-enable by restoring these two route entries.
  // {
  //   path: 'sms',
  //   loadChildren: () => import('./features/sms/sms.routes').then((m) => m.SMS_ROUTES),
  // },
  // {
  //   path: 'whatsapp',
  //   loadChildren: () => import('./features/whatsapp/whatsapp.routes').then((m) => m.WHATSAPP_ROUTES),
  // },
  {
    // Public candidate form — the single generic renderer. No auth guard.
    path: 'form/:token',
    loadComponent: () => import('./features/form/form-render-page').then((m) => m.FormRenderPage),
    title: 'Form · SIDH',
  },
  {
    // The same form from the short link sent in SMS: nsdcpmkvy4.in/f/<12-character code>.
    path: 'f/:token',
    loadComponent: () => import('./features/form/form-render-page').then((m) => m.FormRenderPage),
    title: 'Form · SIDH',
  },
  {
    path: '',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
];
