import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';
import { AuthService } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { StatesService } from '../../core/services/states.service';
import { StateOption } from '../../core/models/sms-template.models';
import {
  ChartPoint,
  DashboardSummary,
  FormInsights,
  FormStatistics,
  RecentActivity,
  TopCampaign,
} from '../../core/models/dashboard.models';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { BarChart } from '../../shared/charts/bar-chart/bar-chart';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, FormsModule, StatCard, DonutChart, BarChart, PortalNav, BaseChartDirective],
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
  // SMS / WhatsApp / IVRS statistics are no longer surfaced — those channels run
  // on the Ozonetel portal. The backend endpoints remain available if needed.
  protected readonly form = signal<FormStatistics | null>(null);

  // --- State-scoped insights (comparison level) ----------------------------
  // The dashboard is the CROSS-campaign overview: one state filter re-slices
  // every chart server-side; per-campaign drill-down lives on campaign detail.
  private readonly statesApi = inject(StatesService);
  private readonly router = inject(Router);
  protected readonly stateOptions = signal<StateOption[]>([]);
  protected readonly selectedStateId = signal<string>('');
  protected readonly insights = signal<FormInsights | null>(null);
  protected readonly insightsLoading = signal(false);

  /** Chart.js polar-area: forms filled per campaign (state scoped, all campaigns). */
  protected readonly campaignPolar = computed<ChartConfiguration<'polarArea'>['data']>(() => {
    const points = this.insights()?.responsesByCampaign ?? [];
    return {
      labels: points.map((p) => p.label),
      datasets: [{ data: points.map((p) => p.value) }],
    };
  });

  /** Clicking a wedge drills into that campaign's detail page. */
  protected readonly polarOptions: ChartConfiguration<'polarArea'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'right', labels: { boxWidth: 12 } } },
    onClick: (_event, elements) => {
      const index = elements[0]?.index;
      if (index === undefined) return;
      const point = this.insights()?.responsesByCampaign[index];
      if (point) this.router.navigate(['/campaigns', point.campaignId]);
    },
  };

  /** Display name for the active filter (used in card subtitles). */
  protected readonly selectedStateName = computed(() => {
    const id = this.selectedStateId();
    if (!id) return null;
    return this.stateOptions().find((s) => String(s.stateId) === id)?.stateName ?? null;
  });

  /** StateChartPoint[] → ChartPoint[] for the bar chart. */
  protected readonly stateChart = computed<ChartPoint[]>(() =>
    (this.insights()?.responsesByState ?? []).map((s) => ({ label: s.label, value: s.value })),
  );

  protected onStateFilterChange(): void {
    this.loadInsights();
  }

  /** Clicking a state bar drives the filter; clicking the active one clears it. */
  protected onStateBarClick(point: ChartPoint): void {
    const match = this.stateOptions().find((s) => s.stateName === point.label);
    if (!match) return;
    const id = String(match.stateId);
    this.selectedStateId.set(this.selectedStateId() === id ? '' : id);
    this.loadInsights();
  }

  protected loadInsights(): void {
    this.insightsLoading.set(true);
    const stateId = this.selectedStateId() ? Number(this.selectedStateId()) : null;
    this.api.getFormInsights(stateId).subscribe({
      next: (res) => {
        this.insights.set(res.data ?? null);
        this.insightsLoading.set(false);
      },
      error: () => {
        this.insights.set(null);
        this.insightsLoading.set(false);
      },
    });
  }

  /** Width % for a completion bar, relative to the busiest campaign. */
  protected completionWidth(sent: number): number {
    const max = (this.insights()?.campaignCompletion ?? []).reduce((m, c) => Math.max(m, c.sent), 0);
    return max > 0 ? Math.max(2, (sent / max) * 100) : 0;
  }

  protected uploadStatusClass(status: string): string {
    const s = (status ?? '').toLowerCase();
    if (s === 'completed') return 'text-bg-success';
    if (s === 'failed') return 'text-bg-danger';
    return 'text-bg-secondary';
  }
  protected readonly activities = signal<RecentActivity[]>([]);
  protected readonly topCampaigns = signal<TopCampaign[]>([]);

  constructor() {
    // Data is user-scoped and needs the bearer token, so load only in the
    // browser (never during server-side rendering).
    afterNextRender(() => {
      this.load();
      this.loadInsights();
      this.statesApi.getStates().subscribe({ next: (r) => this.stateOptions.set(r.data ?? []) });
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    // Each request degrades to null on failure so one broken endpoint doesn't
    // blank the whole dashboard.
    forkJoin({
      summary: this.api.getSummary().pipe(catchError(() => of(null))),
      form: this.api.getFormStatistics().pipe(catchError(() => of(null))),
      activities: this.api.getRecentActivities(15).pipe(catchError(() => of(null))),
      topCampaigns: this.api.getTopCampaigns(5).pipe(catchError(() => of(null))),
    }).subscribe((results) => {
      this.summary.set(results.summary?.data ?? null);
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
