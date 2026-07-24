import { Component, afterNextRender, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import {
  CampaignStatistics,
  DashboardSummary,
  FormStatistics,
  IvrsStatistics,
  RecentActivity,
  SmsStatistics,
  TopCampaign,
  WhatsAppStatistics,
} from '../../core/models/dashboard.models';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { BarChart } from '../../shared/charts/bar-chart/bar-chart';
import { LineChart } from '../../shared/charts/line-chart/line-chart';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, StatCard, DonutChart, BarChart, LineChart, PortalNav],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly auth = inject(AuthService);
  private readonly api = inject(DashboardService);

  protected readonly user = this.auth.currentUser;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly campaign = signal<CampaignStatistics | null>(null);
  protected readonly sms = signal<SmsStatistics | null>(null);
  protected readonly whatsapp = signal<WhatsAppStatistics | null>(null);
  protected readonly ivrs = signal<IvrsStatistics | null>(null);
  protected readonly form = signal<FormStatistics | null>(null);
  protected readonly activities = signal<RecentActivity[]>([]);
  protected readonly topCampaigns = signal<TopCampaign[]>([]);

  constructor() {
    // Data is user-scoped and needs the bearer token, so load only in the
    // browser (never during server-side rendering).
    afterNextRender(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    // Each request degrades to null on failure so one broken endpoint doesn't
    // blank the whole dashboard.
    forkJoin({
      summary: this.api.getSummary().pipe(catchError(() => of(null))),
      campaign: this.api.getCampaignStatistics().pipe(catchError(() => of(null))),
      sms: this.api.getSmsStatistics().pipe(catchError(() => of(null))),
      whatsapp: this.api.getWhatsAppStatistics().pipe(catchError(() => of(null))),
      ivrs: this.api.getIvrsStatistics().pipe(catchError(() => of(null))),
      form: this.api.getFormStatistics().pipe(catchError(() => of(null))),
      activities: this.api.getRecentActivities(15).pipe(catchError(() => of(null))),
      topCampaigns: this.api.getTopCampaigns(5).pipe(catchError(() => of(null))),
    }).subscribe((results) => {
      this.summary.set(results.summary?.data ?? null);
      this.campaign.set(results.campaign?.data ?? null);
      this.sms.set(results.sms?.data ?? null);
      this.whatsapp.set(results.whatsapp?.data ?? null);
      this.ivrs.set(results.ivrs?.data ?? null);
      this.form.set(results.form?.data ?? null);
      this.activities.set(results.activities?.data ?? []);
      this.topCampaigns.set(results.topCampaigns?.data ?? []);

      if (!this.summary()) {
        this.error.set('Could not load dashboard data. Please check the API connection and try again.');
      }
      this.loading.set(false);
    });
  }

  protected logout(): void {
    this.auth.logout();
  }

  /** Formats a duration in seconds as e.g. "2h 05m" / "3m 20s" / "45s". */
  protected formatDuration(totalSeconds: number): string {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
    if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
    return `${s}s`;
  }

  /** Bootstrap badge class for a campaign/message status. */
  protected statusClass(status: string): string {
    const normalized = (status ?? '').toLowerCase();
    if (['completed', 'delivered', 'sent', 'active', 'running'].includes(normalized)) {
      return 'text-bg-success';
    }
    if (['failed', 'error', 'cancelled', 'missed'].includes(normalized)) {
      return 'text-bg-danger';
    }
    if (['draft', 'pending', 'queued', 'scheduled'].includes(normalized)) {
      return 'text-bg-secondary';
    }
    return 'text-bg-info';
  }
}
