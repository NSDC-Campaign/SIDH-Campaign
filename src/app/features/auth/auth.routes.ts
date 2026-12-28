import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '../../core/guards/auth.guard';
import { Login } from './login/login';
import { ForgotPassword } from './forgot-password/forgot-password';
import { ResetPassword } from './reset-password/reset-password';
import { ChangePassword } from './change-password/change-password';
import { MfaSetup } from './mfa-setup/mfa-setup';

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
    // The link a new user gets by e-mail: the same page, worded for a first password.
    path: 'set-password',
    component: ResetPassword,
    data: { firstPassword: true },
    title: 'Set password · SIDH',
  },
  {
    path: 'change-password',
    component: ChangePassword,
    canActivate: [authGuard],
    title: 'Change password · SIDH',
  },
  {
    // No guard: it serves both a signed-in user managing their second factor and a user who
    // has passed the password step but must enrol before a session exists. The component
    // decides which applies, and sends anyone who is neither to /login.
    path: 'mfa-setup',
    component: MfaSetup,
    title: 'Two-step verification · SIDH',
  },
  { path: '**', redirectTo: 'login' },
];
