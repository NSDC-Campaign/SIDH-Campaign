import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { WhatsAppPage } from './whatsapp-page';

/** WhatsApp feature — its own lazy chunk, mounted under /whatsapp. */
export const WHATSAPP_ROUTES: Routes = [
  {
    path: '',
    component: WhatsAppPage,
    canActivate: [authGuard],
    title: 'WhatsApp · SIDH',
  },
  { path: '**', redirectTo: '' },
];
