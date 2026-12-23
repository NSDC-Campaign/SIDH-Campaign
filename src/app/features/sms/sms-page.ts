import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { SmsService } from '../../core/services/sms.service';
import { PagedResult } from '../../core/models/paged-result';
import { SmsDeliveryReport, SmsLog, SmsLogQuery } from '../../core/models/sms.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { SmsTemplatesPanel } from '../sms-templates/sms-templates-panel';

type Tab = 'send' | 'templates' | 'logs' | 'report';

@Component({
  selector: 'app-sms-page',
  imports: [ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, PortalNav, DonutChart, StatCard, SmsTemplatesPanel],
  templateUrl: './sms-page.html',
  styleUrl: './sms-page.scss',
})
export class SmsPage {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(SmsService);

  protected readonly tab = signal<Tab>('send');

  // --- Send ---------------------------------------------------------------
  protected readonly sendForm = this.fb.nonNullable.group({
    campaignId: [null as number | null, [Validators.required, Validators.min(1)]],
    referenceId: ['', [Validators.required]],
  });
  protected readonly sending = signal(false);
  protected readonly sendResult = signal<SmsLog | null>(null);
  protected readonly sendError = signal<string | null>(null);

  // --- Logs ---------------------------------------------------------------
  protected readonly query: SmsLogQuery = {
    page: 1,
    pageSize: 10,
    search: '',
    status: '',
    campaignId: null,
    fromDate: '',
    toDate: '',
    sortBy: 'sentDate',
    sortDescending: true,
  };
  protected readonly logs = signal<PagedResult<SmsLog> | null>(null);
  protected readonly logsLoading = signal(false);
  protected readonly logsError = signal<string | null>(null);
  protected readonly rowBusy = signal<number | null>(null);

  // --- Report -------------------------------------------------------------
  protected readonly reportCampaignId = signal<number | null>(null);
  protected readonly report = signal<SmsDeliveryReport | null>(null);
  protected readonly reportLoading = signal(false);
  protected readonly reportChart = computed<ChartPoint[]>(() =>
    (this.report()?.byStatus ?? []).map((s) => ({ label: this.statusLabel(s.status), value: s.count })),
  );

  constructor() {
    afterNextRender(() => {
      this.loadLogs();
      this.loadReport();
    });
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
  }

  // --- Send ---------------------------------------------------------------
  protected submitSend(): void {
    if (this.sendForm.invalid) {
      this.sendForm.markAllAsTouched();
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    this.sendResult.set(null);

    const raw = this.sendForm.getRawValue();
    this.api
      .send({
        campaignId: Number(raw.campaignId),
        referenceId: raw.referenceId,
      })
      .subscribe({
        next: (res) => {
          this.sending.set(false);
          if (res.success && res.data) {
            this.sendResult.set(res.data);
            this.sendForm.reset({ campaignId: raw.campaignId });
          } else {
            this.sendError.set(res.message || 'Failed to send SMS.');
          }
        },
        error: (err) => {
          this.sending.set(false);
          this.sendError.set(err?.error?.message || 'Failed to send SMS. Check the campaign id and try again.');
        },
      });
  }

  // --- Logs ---------------------------------------------------------------
  protected loadLogs(): void {
    this.logsLoading.set(true);
    this.logsError.set(null);
    this.api.getLogs(this.query).subscribe({
      next: (res) => {
        this.logs.set(res.data);
        this.logsLoading.set(false);
      },
      error: () => {
        this.logsError.set('Could not load SMS logs.');
        this.logsLoading.set(false);
      },
    });
  }

  protected applyFilters(): void {
    this.query.page = 1;
    this.loadLogs();
  }

  protected sortBy(column: string): void {
    if (this.query.sortBy === column) {
      this.query.sortDescending = !this.query.sortDescending;
    } else {
      this.query.sortBy = column;
      this.query.sortDescending = true;
    }
    this.loadLogs();
  }

  protected goToPage(page: number): void {
    const total = this.logs()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.query.page = page;
    this.loadLogs();
  }

  protected retry(smsLogId: number): void {
    this.rowBusy.set(smsLogId);
    this.api.retry(smsLogId).subscribe({
      next: () => {
        this.rowBusy.set(null);
        this.loadLogs();
      },
      error: () => this.rowBusy.set(null),
    });
  }

  protected refreshRowStatus(smsLogId: number): void {
    this.rowBusy.set(smsLogId);
    this.api.getStatus(smsLogId).subscribe({
      next: () => {
        this.rowBusy.set(null);
        this.loadLogs();
      },
      error: () => this.rowBusy.set(null),
    });
  }

  // --- Report -------------------------------------------------------------
  protected loadReport(): void {
    this.reportLoading.set(true);
    this.api.getDeliveryReport(this.reportCampaignId()).subscribe({
      next: (res) => {
        this.report.set(res.data);
        this.reportLoading.set(false);
      },
      error: () => this.reportLoading.set(false),
    });
  }

  // --- Shared helpers -----------------------------------------------------
  /** There is no delivery report for SMS: "Sent" means Tata Tele accepted it, shown as "Submitted". */
  protected statusLabel(status: string | null): string {
    return status === 'Sent' ? 'Submitted' : status || '—';
  }

  protected statusClass(status: string | null): string {
    const s = (status ?? '').toLowerCase();
    if (['delivered', 'sent'].includes(s)) return 'text-bg-success';
    if (['failed', 'error', 'undelivered', 'rejected'].includes(s)) return 'text-bg-danger';
    if (['pending', 'queued'].includes(s)) return 'text-bg-secondary';
    return 'text-bg-info';
  }

  protected isFailed(status: string | null): boolean {
    return ['failed', 'error', 'undelivered', 'rejected'].includes((status ?? '').toLowerCase());
  }
}
