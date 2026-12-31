import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CampaignSkipService } from '../../../core/services/campaign-skip.service';
import { CampaignSkipQuery, CampaignSkipRow, CampaignSkipSummary } from '../../../core/models/campaign-skip.models';
import { PagedResult } from '../../../core/models/paged-result';
import { ChartPoint } from '../../../core/models/dashboard.models';
import { ExportButton } from '../../../shared/export-button/export-button';
import { DonutChart } from '../../../shared/charts/donut-chart/donut-chart';

/**
 * "Skipped candidates" on the campaign page: the people this campaign meant to contact (SMS or the dialer) but did
 * not, by reason, with a list and an Excel download. Reference IDs and states only. People reached since drop out.
 */
@Component({
  selector: 'app-campaign-skipped',
  imports: [DatePipe, DecimalPipe, FormsModule, DonutChart, ExportButton],
  templateUrl: './campaign-skipped.html',
})
export class CampaignSkipped {
  private readonly api = inject(CampaignSkipService);

  readonly campaignId = input.required<number>();
  /** Bump to reload (after a send or a push). */
  readonly version = input(0);

  protected readonly summary = signal<CampaignSkipSummary | null>(null);
  protected readonly page = signal<PagedResult<CampaignSkipRow> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly query: CampaignSkipQuery = { page: 1, pageSize: 10, reason: '', search: '' };
  /** The filters the list on screen was loaded with; the Excel file uses the same ones. */
  private listQuery: CampaignSkipQuery = { ...this.query };
  protected readonly exportRequest = () => this.api.exportExcel(this.campaignId(), this.listQuery);

  protected readonly chart = computed<ChartPoint[]>(() =>
    (this.summary()?.reasons ?? []).map((r) => ({ label: r.label, value: r.count })),
  );

  constructor() {
    effect(() => {
      this.campaignId();
      this.version();
      untracked(() => this.reload());
    });
  }

  protected reload(): void {
    this.api.summary(this.campaignId()).subscribe({
      next: (res) => {
        this.summary.set(res.data);
        this.error.set(null);
      },
      error: () => this.error.set('Could not load the skipped candidates.'),
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    const query = { ...this.query };
    this.api.list(this.campaignId(), query).subscribe({
      next: (res) => {
        this.listQuery = query;
        this.page.set(res.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected applyFilters(): void {
    this.query.page = 1;
    this.load();
  }

  protected filterBy(reason: string): void {
    this.query.reason = this.query.reason === reason ? '' : reason;
    this.applyFilters();
  }

  protected goTo(page: number): void {
    const total = this.page()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.query.page = page;
    this.load();
  }
}
