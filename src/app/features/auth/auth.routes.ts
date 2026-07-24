import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '../../core/guards/auth.guard';
import { Login } from './login/login';
import { ForgotPassword } from './forgot-password/forgot-password';
import { ResetPassword } from './reset-password/reset-password';
import { ChangePassword } from './change-password/change-password';

/**
 * Auth/account feature. These components are statically imported so the whole
 * feature ships as ONE lazy chunk, loaded on first navigation to any of its
 * routes. Mounted at the app root, so the public URLs stay flat
 * (/login, /forgot-password, /reset-password, /change-password).
 */
export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    component: Login,
    canActivate: [guestGuard],
    title: 'Sign in · SIDH',
  },
  {
    path: 'forgot-password',
    component: ForgotPassword,
    canActivate: [guestGuard],
    title: 'Forgot password · SIDH',
  },
  {
    path: 'reset-password',
    component: ResetPassword,
    title: 'Reset password · SIDH',
  },
  {
    path: 'change-password',
    component: ChangePassword,
    canActivate: [authGuard],
    title: 'Change password · SIDH',
  },
  { path: '**', redirectTo: 'login' },
];
