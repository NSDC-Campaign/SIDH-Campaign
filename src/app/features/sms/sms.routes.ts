import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { SmsPage } from './sms-page';

/** SMS feature — its own lazy chunk, mounted under /sms. */
export const SMS_ROUTES: Routes = [
  {
    path: '',
    component: SmsPage,
    canActivate: [authGuard],
    title: 'SMS · SIDH',
  },
  { path: '**', redirectTo: '' },
];
