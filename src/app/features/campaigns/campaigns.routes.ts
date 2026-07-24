import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { CampaignList } from './campaign-list';
import { CampaignDetailPage } from './campaign-detail';

/** Campaigns feature — its own lazy chunk, mounted under /campaigns. */
export const CAMPAIGNS_ROUTES: Routes = [
  {
    path: '',
    component: CampaignList,
    canActivate: [authGuard],
    title: 'Campaigns · SIDH',
  },
  {
    path: ':id',
    component: CampaignDetailPage,
    canActivate: [authGuard],
    title: 'Campaign · SIDH',
  },
  { path: '**', redirectTo: '' },
];
