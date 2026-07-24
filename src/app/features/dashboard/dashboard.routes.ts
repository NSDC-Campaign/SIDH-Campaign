import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { Dashboard } from './dashboard';

/**
 * Dashboard feature — its own lazy chunk (component + all chart components).
 * Mounted under the /dashboard prefix.
 */
export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    component: Dashboard,
    canActivate: [authGuard],
    title: 'Dashboard · SIDH',
  },
  { path: '**', redirectTo: '' },
];
