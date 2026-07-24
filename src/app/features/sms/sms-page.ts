import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { SmsService } from '../../core/services/sms.service';
import { PagedResult } from '../../core/models/paged-result';
import { SmsBulkResult, SmsDeliveryReport, SmsLog, SmsLogQuery } from '../../core/models/sms.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { CandidatePicker } from '../../shared/candidate-picker/candidate-picker';
import { SmsTemplatesPanel } from '../sms-templates/sms-templates-panel';

type Tab = 'send' | 'templates' | 'logs' | 'report';
type SendMode = 'single' | 'bulk';

@Component({
  selector: 'app-sms-page',
  imports: [ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, PortalNav, DonutChart, StatCard, CandidatePicker, SmsTemplatesPanel],
  templateUrl: './sms-page.html',
  styleUrl: './sms-page.scss',
})
export class SmsPage {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(SmsService);

  protected readonly tab = signal<Tab>('send');

  // --- Send ---------------------------------------------------------------
  protected readonly sendMode = signal<SendMode>('single');

  protected readonly sendForm = this.fb.nonNullable.group({
    campaignId: [null as number | null, [Validators.required, Validators.min(1)]],
    referenceId: ['', [Validators.required]],
    message: ['', [Validators.required, Validators.maxLength(1000)]],
  });
  protected readonly sending = signal(false);
  protected readonly sendResult = signal<SmsLog | null>(null);
  protected readonly sendError = signal<string | null>(null);
  protected readonly messageLength = signal(0);

  // --- Bulk send (to all / selected SIDH candidates) ----------------------
  protected readonly bulkForm = this.fb.nonNullable.group({
    campaignId: [null as number | null, [Validators.required, Validators.min(1)]],
    message: ['', [Validators.required, Validators.maxLength(1000)]],
  });
  protected readonly bulkRefs = signal<string[]>([]);
  protected readonly bulkSending = signal(false);
  protected readonly bulkResult = signal<SmsBulkResult | null>(null);
  protected readonly bulkError = signal<string | null>(null);
  protected readonly bulkMessageLength = signal(0);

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
    (this.report()?.byStatus ?? []).map((s) => ({ label: s.status, value: s.count })),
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

  protected onMessageInput(value: string): void {
    this.messageLength.set(value.length);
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
        message: raw.message,
      })
      .subscribe({
        next: (res) => {
          this.sending.set(false);
          if (res.success && res.data) {
            this.sendResult.set(res.data);
            this.sendForm.reset({ campaignId: raw.campaignId });
            this.messageLength.set(0);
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

  protected onBulkMessageInput(value: string): void {
    this.bulkMessageLength.set(value.length);
  }

  protected submitBulk(): void {
    if (this.bulkForm.invalid) {
      this.bulkForm.markAllAsTouched();
      return;
    }
    this.bulkSending.set(true);
    this.bulkError.set(null);
    this.bulkResult.set(null);

    const raw = this.bulkForm.getRawValue();
    const refs = this.bulkRefs();
    this.api
      .sendBulk({
        campaignId: Number(raw.campaignId),
        message: raw.message,
        // Selected reference ids, or all candidates when none are picked.
        referenceIds: refs.length > 0 ? refs : null,
      })
      .subscribe({
        next: (res) => {
          this.bulkSending.set(false);
          if (res.success && res.data) {
            this.bulkResult.set(res.data);
            this.loadLogs();
          } else {
            this.bulkError.set(res.message || 'Bulk send failed.');
          }
        },
        error: (err) => {
          this.bulkSending.set(false);
          this.bulkError.set(err?.error?.message || 'Bulk send failed. Please try again.');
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
