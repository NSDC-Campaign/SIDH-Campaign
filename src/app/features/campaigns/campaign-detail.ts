import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { CampaignService } from '../../core/services/campaign.service';
import { SidhService } from '../../core/services/sidh.service';
import { WhatsAppService } from '../../core/services/whatsapp.service';
import { PagedResult } from '../../core/models/paged-result';
import {
  CampaignDashboard,
  CampaignDetail,
  CampaignExecutionResult,
  CampaignRecipient,
  CampaignRecipientQuery,
  GeneratedFormLink,
} from '../../core/models/campaign.models';
import { WhatsAppTemplate } from '../../core/models/whatsapp.models';
import { ApiResponse } from '../../core/models/auth.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { BarChart } from '../../shared/charts/bar-chart/bar-chart';
import { CandidatePicker } from '../../shared/candidate-picker/candidate-picker';

@Component({
  selector: 'app-campaign-detail',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, PortalNav, StatCard, DonutChart, BarChart, CandidatePicker],
  templateUrl: './campaign-detail.html',
  styleUrl: './campaign-detail.scss',
})
export class CampaignDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CampaignService);
  private readonly sidh = inject(SidhService);
  private readonly whatsapp = inject(WhatsAppService);

  protected readonly campaignId = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly dashboard = signal<CampaignDashboard | null>(null);
  /** Full campaign record — carries the SMS template linkage the dashboard omits. */
  protected readonly detail = signal<CampaignDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly recipients = signal<PagedResult<CampaignRecipient> | null>(null);
  protected readonly recipientsQuery: CampaignRecipientQuery = { page: 1, pageSize: 10, search: '', deliveryStatus: '' };
  protected readonly recipientsLoading = signal(false);

  protected readonly scheduleOpen = signal(false);
  protected scheduleDate = '';

  // Bulk execution
  protected readonly candidateCount = signal<number | null>(null);
  /** All SIDH reference ids — used to batch the "send to all" case with progress. */
  protected readonly allRefs = signal<string[]>([]);
  protected readonly executeOpen = signal(false);
  protected readonly executing = signal(false);
  protected readonly execResult = signal<CampaignExecutionResult | null>(null);
  protected readonly execError = signal<string | null>(null);
  protected readonly pickerOpen = signal(false);
  protected readonly selectedRefs = signal<string[]>([]);
  protected execMessage = '';
  protected execTemplate = '';
  protected execParams = '';

  // Form links (Ozonetel demo): generate encoded per-candidate URLs without
  // sending anything, for hand-off to an external campaign operator.
  protected readonly linksOpen = signal(false);
  protected readonly generatingLinks = signal(false);
  protected readonly generatedLinks = signal<GeneratedFormLink[]>([]);
  protected readonly linksError = signal<string | null>(null);
  protected readonly linkPickerOpen = signal(false);
  protected readonly linkSelectedRefs = signal<string[]>([]);
  protected readonly copiedUrl = signal<string | null>(null);

  protected openGenerateLinks(): void {
    this.linksError.set(null);
    this.generatedLinks.set([]);
    this.linkSelectedRefs.set([]);
    this.linkPickerOpen.set(true);
    this.linksOpen.set(true);
  }

  protected closeGenerateLinks(): void {
    this.linksOpen.set(false);
  }

  protected generateLinks(): void {
    this.generatingLinks.set(true);
    this.linksError.set(null);
    this.api.generateLinks(this.campaignId, { referenceIds: this.linkSelectedRefs() }).subscribe({
      next: (res) => {
        this.generatingLinks.set(false);
        if (res.success && res.data) {
          this.generatedLinks.set(res.data);
          this.linkPickerOpen.set(false);
          this.loadRecipients();
        } else {
          this.linksError.set(res.message || 'Could not generate links.');
        }
      },
      error: (err) => {
        this.generatingLinks.set(false);
        this.linksError.set(err?.error?.message || 'Could not generate links.');
      },
    });
  }

  protected copyLink(url: string): void {
    navigator.clipboard?.writeText(url).then(() => {
      this.copiedUrl.set(url);
      setTimeout(() => this.copiedUrl.set(null), 2000);
    });
  }

  // WhatsApp template picker — the language code is derived from the chosen
  // template (Meta/MSG91 templates are registered per-language) rather than
  // typed by the operator, so the execute request always carries the language
  // the template was actually approved under.
  protected readonly whatsAppTemplates = signal<WhatsAppTemplate[]>([]);
  protected readonly whatsAppTemplatesLoading = signal(false);

  /** Plain method (not computed) — execTemplate is an ngModel field, not a signal. */
  protected selectedWhatsAppTemplate(): WhatsAppTemplate | null {
    return this.whatsAppTemplates().find((t) => t.name === this.execTemplate) ?? null;
  }

  // Live progress (client-driven batched send)
  protected readonly execTotal = signal(0);
  protected readonly execProcessed = signal(0);
  protected readonly execSent = signal(0);
  protected readonly execFailed = signal(0);
  protected readonly execDone = signal(false);
  protected readonly execProgressPct = computed(() => {
    const total = this.execTotal();
    return total > 0 ? Math.round((this.execProcessed() / total) * 100) : 0;
  });

  /** Messages still to process in the current run. */
  protected readonly execRemaining = computed(() => Math.max(0, this.execTotal() - this.execProcessed()));

  protected readonly statusChart = computed<ChartPoint[]>(() =>
    (this.dashboard()?.recipientsByStatus ?? []).map((s) => ({ label: s.label, value: s.value })),
  );
  protected readonly channelChart = computed<ChartPoint[]>(() =>
    (this.dashboard()?.messagesByChannel ?? []).map((s) => ({ label: s.label, value: s.value })),
  );

  /**
   * True when this is an SMS campaign that can't be executed yet because no SMS
   * template is attached — the backend rejects such an execute, so we block it
   * up front instead of failing after the operator picks candidates.
   */
  protected readonly smsNeedsTemplate = computed<boolean>(() => {
    const d = this.dashboard();
    const detail = this.detail();
    return d?.channel === 'SMS' && detail != null && detail.smsTemplateId == null;
  });

  constructor() {
    afterNextRender(() => {
      this.loadDashboard();
      this.loadDetail();
      this.loadRecipients();
      this.sidh.getCandidates().subscribe({
        next: (res) => {
          const candidates = res.data ?? [];
          this.candidateCount.set(candidates.length);
          this.allRefs.set(candidates.map((c) => c.referenceId));
        },
        error: () => this.candidateCount.set(null),
      });
    });
  }

  protected loadDetail(): void {
    this.api.getCampaign(this.campaignId).subscribe({
      next: (res) => this.detail.set(res.data),
      error: () => this.detail.set(null),
    });
  }

  // --- Bulk execution -----------------------------------------------------
  protected canExecute(channel: string): boolean {
    return ['SMS', 'WhatsApp', 'IVRS'].includes(channel);
  }

  protected openExecute(): void {
    if (this.smsNeedsTemplate()) {
      this.flash('This SMS campaign has no template. Add one from the Campaigns list (Edit) first.', true);
      return;
    }
    this.execResult.set(null);
    this.execError.set(null);
    this.execMessage = '';
    this.execTemplate = '';
    this.execParams = '';
    this.pickerOpen.set(false);
    this.selectedRefs.set([]);
    this.resetProgress();
    this.executeOpen.set(true);

    if (this.dashboard()?.channel === 'WhatsApp' && this.whatsAppTemplates().length === 0) {
      this.whatsAppTemplatesLoading.set(true);
      this.whatsapp.getTemplates().subscribe({
        next: (res) => {
          this.whatsAppTemplates.set(res.data ?? []);
          this.whatsAppTemplatesLoading.set(false);
        },
        error: () => this.whatsAppTemplatesLoading.set(false),
      });
    }
  }

  protected closeExecute(): void {
    this.executeOpen.set(false);
  }

  private resetProgress(): void {
    this.execTotal.set(0);
    this.execProcessed.set(0);
    this.execSent.set(0);
    this.execFailed.set(0);
    this.execDone.set(false);
  }

  /** Number of recipients sent per request — small enough to keep the progress bar lively. */
  private static readonly ExecuteBatchSize = 5;

  /**
   * Sends in small batches (the execute endpoint accepts a subset of referenceIds),
   * advancing the progress bar after each batch. Aggregate sent/failed accumulate live.
   */
  protected async confirmExecute(): Promise<void> {
    const channel = this.dashboard()?.channel ?? '';
    const targets = this.selectedRefs().length > 0 ? [...this.selectedRefs()] : [...this.allRefs()];

    if (targets.length === 0) {
      this.execError.set('No candidates available to send to.');
      return;
    }

    const params = this.execParams.trim()
      ? this.execParams.split(',').map((p) => p.trim()).filter(Boolean)
      : null;
    const languageCode = channel === 'WhatsApp' ? (this.selectedWhatsAppTemplate()?.languageCode ?? 'en') : null;

    this.execError.set(null);
    this.execResult.set(null);
    this.resetProgress();
    this.execTotal.set(targets.length);
    this.executing.set(true);

    const batch = CampaignDetailPage.ExecuteBatchSize;
    try {
      for (let i = 0; i < targets.length; i += batch) {
        const slice = targets.slice(i, i + batch);
        const res = await firstValueFrom(
          this.api.execute(this.campaignId, {
            referenceIds: slice,
            message: channel === 'SMS' ? this.execMessage : null,
            templateName: channel === 'WhatsApp' ? this.execTemplate : null,
            languageCode,
            parameters: channel === 'WhatsApp' ? params : null,
          }),
        );

        if (res.success && res.data) {
          const d = res.data;
          this.execSent.update((n) => n + d.sent);
          this.execFailed.update((n) => n + d.failed);
        } else {
          // The whole batch could not be dispatched — count it as failed.
          this.execFailed.update((n) => n + slice.length);
        }
        this.execProcessed.update((n) => n + slice.length);
      }

      this.execDone.set(true);
      this.execResult.set({
        campaignId: this.campaignId,
        channel,
        totalCandidates: this.execTotal(),
        sent: this.execSent(),
        failed: this.execFailed(),
      });
      this.flash(`Executed: ${this.execSent()} sent, ${this.execFailed()} failed of ${this.execTotal()}.`);
      this.loadDashboard();
      this.loadRecipients();
    } catch (err: any) {
      this.execError.set(err?.error?.message || 'Execution failed.');
    } finally {
      this.executing.set(false);
    }
  }

  protected loadDashboard(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getDashboard(this.campaignId).subscribe({
      next: (res) => {
        this.dashboard.set(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load the campaign.');
        this.loading.set(false);
      },
    });
  }

  protected loadRecipients(): void {
    this.recipientsLoading.set(true);
    this.api.getRecipients(this.campaignId, this.recipientsQuery).subscribe({
      next: (res) => {
        this.recipients.set(res.data);
        this.recipientsLoading.set(false);
      },
      error: () => this.recipientsLoading.set(false),
    });
  }

  protected applyRecipientFilters(): void {
    this.recipientsQuery.page = 1;
    this.loadRecipients();
  }

  protected recipientsPage(page: number): void {
    const total = this.recipients()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.recipientsQuery.page = page;
    this.loadRecipients();
  }

  // --- Lifecycle ----------------------------------------------------------
  protected start(): void {
    this.runAction(this.api.start(this.campaignId), 'Campaign started.');
  }
  protected stop(): void {
    this.runAction(this.api.stop(this.campaignId), 'Campaign stopped.');
  }
  protected retry(): void {
    this.runAction(this.api.retry(this.campaignId), 'Campaign retry triggered.');
  }

  protected confirmSchedule(): void {
    if (!this.scheduleDate) return;
    const iso = new Date(this.scheduleDate).toISOString();
    this.runAction(this.api.schedule(this.campaignId, { scheduledDate: iso }), 'Campaign scheduled.');
    this.scheduleOpen.set(false);
  }

  private runAction(request$: Observable<ApiResponse<CampaignDetail>>, ok: string): void {
    this.busy.set(true);
    request$.subscribe({
      next: (res) => {
        this.busy.set(false);
        if (res.success) {
          this.flash(ok);
          this.loadDashboard();
        } else {
          this.flash(res.message || 'Action failed.', true);
        }
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.message || 'Action failed.', true);
      },
    });
  }

  // --- Status rules -------------------------------------------------------
  protected canStart = (s: string) => ['Draft', 'Scheduled', 'Stopped', 'Failed'].includes(s);
  protected canStop = (s: string) => ['Running', 'Scheduled'].includes(s);
  protected canSchedule = (s: string) => ['Draft', 'Stopped'].includes(s);
  protected canRetry = (s: string) => ['Failed', 'Stopped'].includes(s);

  protected statusClass(status: string): string {
    const s = (status ?? '').toLowerCase();
    if (s === 'running') return 'text-bg-success';
    if (s === 'completed') return 'text-bg-primary';
    if (['failed', 'cancelled'].includes(s)) return 'text-bg-danger';
    if (s === 'scheduled') return 'text-bg-info';
    if (s === 'stopped') return 'text-bg-warning';
    return 'text-bg-secondary';
  }

  private flash(text: string, isError = false): void {
    this.notice.set((isError ? '⚠ ' : '✓ ') + text);
    setTimeout(() => this.notice.set(null), 4000);
  }
}
