import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { PagedResult } from '../../core/models/paged-result';
import { WhatsAppService } from '../../core/services/whatsapp.service';
import {
  WhatsAppDeliveryReport,
  WhatsAppLogQuery,
  WhatsAppMessage,
  WhatsAppStatus,
  WhatsAppTemplate,
  WhatsAppTemplateCreateResponse,
} from '../../core/models/whatsapp.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { StatCard } from '../../shared/charts/stat-card/stat-card';

type Tab = 'send' | 'templates' | 'logs' | 'status' | 'report';

/** One editable language row in the create-template form. */
interface TemplateLangDraft {
  languageCode: string;
  body: string;
  header: string;
  footer: string;
  /** Comma-separated sample values for the body placeholders. */
  example: string;
}

@Component({
  selector: 'app-whatsapp-page',
  imports: [ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, PortalNav, DonutChart, StatCard],
  templateUrl: './whatsapp-page.html',
  styleUrl: './whatsapp-page.scss',
})
export class WhatsAppPage {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(WhatsAppService);

  protected readonly tab = signal<Tab>('send');

  // --- Templates ----------------------------------------------------------
  protected readonly templates = signal<WhatsAppTemplate[]>([]);
  protected readonly templatesLoading = signal(false);
  protected readonly params = signal<string[]>([]);

  // --- Send ---------------------------------------------------------------
  protected readonly sendForm = this.fb.nonNullable.group({
    campaignId: [null as number | null, [Validators.required, Validators.min(1)]],
    referenceId: ['', [Validators.required]],
    templateName: ['', [Validators.required]],
  });
  protected readonly sending = signal(false);
  protected readonly sendResult = signal<WhatsAppMessage | null>(null);
  protected readonly sendError = signal<string | null>(null);

  protected readonly selectedTemplate = computed<WhatsAppTemplate | null>(() => {
    const name = this.selectedName();
    return this.templates().find((t) => t.name === name) ?? null;
  });
  // Track the chosen template name reactively for the preview.
  private readonly selectedName = signal<string>('');

  protected readonly preview = computed<string>(() => {
    const tpl = this.selectedTemplate();
    if (!tpl?.body) return '';
    const values = this.params();
    return tpl.body.replace(/\{\{(\d+)\}\}/g, (_m, n) => {
      const val = values[Number(n) - 1];
      return val ? val : `{{${n}}}`;
    });
  });

  // --- Status lookup ------------------------------------------------------
  protected readonly lookupId = signal<number | null>(null);
  protected readonly statusResult = signal<WhatsAppStatus | null>(null);
  protected readonly statusLoading = signal(false);
  protected readonly statusError = signal<string | null>(null);

  // --- Report -------------------------------------------------------------
  protected readonly reportCampaignId = signal<number | null>(null);
  protected readonly report = signal<WhatsAppDeliveryReport | null>(null);
  protected readonly reportLoading = signal(false);
  protected readonly retryResult = signal<string | null>(null);
  protected readonly reportChart = computed<ChartPoint[]>(() =>
    (this.report()?.byStatus ?? []).map((s) => ({ label: s.status, value: s.count })),
  );

  // --- Create template (multi-language) -----------------------------------
  protected ctName = '';
  protected ctCategory = 'UTILITY';
  protected ctLanguages: TemplateLangDraft[] = [{ languageCode: 'en', body: '', header: '', footer: '', example: '' }];
  protected readonly creating = signal(false);
  protected readonly createResult = signal<WhatsAppTemplateCreateResponse | null>(null);
  protected readonly createError = signal<string | null>(null);

  // --- Logs ---------------------------------------------------------------
  protected logQuery: WhatsAppLogQuery = { page: 1, pageSize: 20, sortBy: 'sentDate', sortDescending: true };
  protected readonly logs = signal<PagedResult<WhatsAppMessage> | null>(null);
  protected readonly logsLoading = signal(false);
  protected readonly logsError = signal<string | null>(null);
  protected readonly rowBusy = signal<number | null>(null);

  constructor() {
    afterNextRender(() => {
      this.loadTemplates();
      this.loadReport();
    });
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'logs' && this.logs() === null) {
      this.loadLogs();
    }
  }

  // --- Create template (multi-language) -----------------------------------
  protected addLanguage(): void {
    this.ctLanguages = [...this.ctLanguages, { languageCode: '', body: '', header: '', footer: '', example: '' }];
  }

  protected removeLanguage(index: number): void {
    if (this.ctLanguages.length <= 1) return;
    this.ctLanguages = this.ctLanguages.filter((_, i) => i !== index);
  }

  protected submitCreate(): void {
    this.createError.set(null);
    this.createResult.set(null);

    const name = this.ctName.trim();
    if (!name || this.ctLanguages.some((l) => !l.languageCode.trim() || !l.body.trim())) {
      this.createError.set('Provide a template name and, for each language, a code and body.');
      return;
    }

    this.creating.set(true);
    this.api
      .createTemplate({
        name,
        category: this.ctCategory,
        languages: this.ctLanguages.map((l) => ({
          languageCode: l.languageCode.trim(),
          body: l.body,
          header: l.header.trim() || null,
          footer: l.footer.trim() || null,
          example: l.example
            .split(',')
            .map((v) => v.trim())
            .filter((v) => v.length > 0),
        })),
      })
      .subscribe({
        next: (res) => {
          this.creating.set(false);
          if (res.data) this.createResult.set(res.data);
          if (res.success) {
            this.ctName = '';
            this.ctLanguages = [{ languageCode: 'en', body: '', header: '', footer: '', example: '' }];
            this.loadTemplates();
          } else {
            this.createError.set(res.message || 'Template submission failed.');
          }
        },
        error: (err) => {
          this.creating.set(false);
          this.createError.set(err?.error?.message || 'Template submission failed.');
        },
      });
  }

  /** Total distinct {{n}} placeholders across a body — a quick param-count hint. */
  protected paramCount(body: string): number {
    const found = new Set((body.match(/\{\{\s*\d+\s*\}\}/g) ?? []).map((m) => m.replace(/\D/g, '')));
    return found.size;
  }

  // --- Logs ---------------------------------------------------------------
  protected loadLogs(): void {
    this.logsLoading.set(true);
    this.logsError.set(null);
    this.api.getLogs(this.logQuery).subscribe({
      next: (res) => {
        this.logs.set(res.data);
        this.logsLoading.set(false);
      },
      error: () => {
        this.logsError.set('Could not load WhatsApp logs.');
        this.logsLoading.set(false);
      },
    });
  }

  protected applyLogFilters(): void {
    this.logQuery.page = 1;
    this.loadLogs();
  }

  protected sortLogs(field: string): void {
    if (this.logQuery.sortBy === field) {
      this.logQuery.sortDescending = !this.logQuery.sortDescending;
    } else {
      this.logQuery.sortBy = field;
      this.logQuery.sortDescending = true;
    }
    this.loadLogs();
  }

  protected goToLogPage(page: number): void {
    const total = this.logs()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.logQuery.page = page;
    this.loadLogs();
  }

  protected refreshRowStatus(id: number): void {
    this.rowBusy.set(id);
    this.api.getStatus(id).subscribe({
      next: () => this.reloadRow(),
      error: () => this.rowBusy.set(null),
    });
  }

  protected retryRow(id: number): void {
    this.rowBusy.set(id);
    this.api.retry(id).subscribe({
      next: () => this.reloadRow(),
      error: () => this.rowBusy.set(null),
    });
  }

  private reloadRow(): void {
    this.api.getLogs(this.logQuery).subscribe({
      next: (res) => {
        this.logs.set(res.data);
        this.rowBusy.set(null);
      },
      error: () => this.rowBusy.set(null),
    });
  }

  protected loadTemplates(): void {
    this.templatesLoading.set(true);
    this.api.getTemplates().subscribe({
      next: (res) => {
        this.templates.set(res.data ?? []);
        this.templatesLoading.set(false);
      },
      error: () => this.templatesLoading.set(false),
    });
  }

  protected onTemplateChange(): void {
    const name = this.sendForm.controls.templateName.value;
    this.selectedName.set(name);
    const tpl = this.templates().find((t) => t.name === name);
    this.params.set(new Array(tpl?.parameterCount ?? 0).fill(''));
  }

  protected updateParam(index: number, value: string): void {
    this.params.update((arr) => {
      const next = [...arr];
      next[index] = value;
      return next;
    });
  }

  protected submitSend(): void {
    if (this.sendForm.invalid) {
      this.sendForm.markAllAsTouched();
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    this.sendResult.set(null);

    const raw = this.sendForm.getRawValue();
    const tpl = this.selectedTemplate();
    this.api
      .send({
        campaignId: Number(raw.campaignId),
        referenceId: raw.referenceId,
        templateName: raw.templateName,
        languageCode: tpl?.languageCode ?? 'en',
        parameters: this.params(),
      })
      .subscribe({
        next: (res) => {
          this.sending.set(false);
          if (res.success && res.data) {
            this.sendResult.set(res.data);
          } else {
            this.sendError.set(res.message || 'Failed to send message.');
          }
        },
        error: (err) => {
          this.sending.set(false);
          this.sendError.set(err?.error?.message || 'Failed to send WhatsApp message.');
        },
      });
  }

  // --- Status lookup ------------------------------------------------------
  protected lookup(): void {
    const id = this.lookupId();
    if (id == null) return;
    this.statusLoading.set(true);
    this.statusError.set(null);
    this.statusResult.set(null);
    this.api.getStatus(id).subscribe({
      next: (res) => {
        this.statusLoading.set(false);
        if (res.success && res.data) {
          this.statusResult.set(res.data);
        } else {
          this.statusError.set(res.message || 'Message not found.');
        }
      },
      error: (err) => {
        this.statusLoading.set(false);
        this.statusError.set(err?.error?.message || 'Message not found.');
      },
    });
  }

  protected retryLookup(): void {
    const current = this.statusResult();
    if (!current) return;
    this.statusLoading.set(true);
    this.api.retry(current.whatsAppLogId).subscribe({
      next: () => this.lookup(),
      error: () => this.statusLoading.set(false),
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

  protected retryFailed(): void {
    this.retryResult.set(null);
    this.api.retryFailed(this.reportCampaignId()).subscribe({
      next: (res) => {
        if (res.data) {
          this.retryResult.set(`Retried ${res.data.attempted} — ${res.data.succeeded} succeeded, ${res.data.failed} failed.`);
        }
        this.loadReport();
      },
    });
  }

  // --- Shared helpers -----------------------------------------------------
  protected statusClass(status: string | null): string {
    const s = (status ?? '').toLowerCase();
    if (s === 'read') return 'text-bg-primary';
    if (s === 'delivered' || s === 'sent') return 'text-bg-success';
    if (['failed', 'error', 'undelivered', 'rejected'].includes(s)) return 'text-bg-danger';
    if (s === 'pending') return 'text-bg-secondary';
    return 'text-bg-info';
  }

  protected isFailed(status: string | null): boolean {
    return ['failed', 'error', 'undelivered', 'rejected'].includes((status ?? '').toLowerCase());
  }
}
