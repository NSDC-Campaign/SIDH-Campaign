import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';
import { CampaignService } from '../../core/services/campaign.service';
import { AccessService } from '../../core/services/access.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { SidhService } from '../../core/services/sidh.service';
import { StatesService } from '../../core/services/states.service';
import { WhatsAppService } from '../../core/services/whatsapp.service';
import { FormInsights } from '../../core/models/dashboard.models';
import { PagedResult } from '../../core/models/paged-result';
import {
  CampaignDashboard,
  CampaignDetail,
  CampaignExecutionResult,
  CampaignRecipient,
  CampaignPushPreview,
  CampaignRecipientQuery,
  GeneratedFormLink,
  OzonetelPushResult,
  OzonetelUpload,
} from '../../core/models/campaign.models';
import { WhatsAppTemplate } from '../../core/models/whatsapp.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { BarChart } from '../../shared/charts/bar-chart/bar-chart';
import { LineChart } from '../../shared/charts/line-chart/line-chart';
import { CandidatePicker } from '../../shared/candidate-picker/candidate-picker';
import { AudienceReview } from './audience-review/audience-review';

@Component({
  selector: 'app-campaign-detail',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, PortalNav, StatCard, DonutChart, BarChart, LineChart, CandidatePicker, AudienceReview, BaseChartDirective],
  templateUrl: './campaign-detail.html',
  styleUrl: './campaign-detail.scss',
})
export class CampaignDetailPage {
  private readonly route = inject(ActivatedRoute);
  protected readonly access = inject(AccessService);
  private readonly api = inject(CampaignService);
  private readonly sidh = inject(SidhService);
  private readonly states = inject(StatesService);
  private readonly whatsapp = inject(WhatsAppService);
  private readonly dashboardApi = inject(DashboardService);

  protected readonly campaignId = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly dashboard = signal<CampaignDashboard | null>(null);
  /** Full campaign record — carries the SMS template linkage the dashboard omits. */
  protected readonly detail = signal<CampaignDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly recipients = signal<PagedResult<CampaignRecipient> | null>(null);
  protected readonly recipientsQuery: CampaignRecipientQuery = { page: 1, pageSize: 10, search: '', deliveryStatus: '' };
  protected readonly recipientsLoading = signal(false);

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

  // Push to Ozonetel: uploads phone + both personalized form URLs for every
  // candidate in the campaign's target states (optionally narrowed by the
  // picker). Ozonetel then runs the SMS / WhatsApp / IVRS / calling campaign.
  protected readonly ozonetelOpen = signal(false);
  protected readonly pushing = signal(false);
  protected readonly pushResult = signal<OzonetelPushResult | null>(null);
  protected readonly pushError = signal<string | null>(null);
  protected readonly ozonetelPickerOpen = signal(false);
  protected readonly ozonetelSelectedRefs = signal<string[]>([]);
  protected readonly uploads = signal<OzonetelUpload[]>([]);
  protected readonly uploadsLoading = signal(false);

  /**
   * WhatsApp campaigns are sent by this app through Ozonetel's WhatsApp API, one
   * message per candidate. They are never uploaded to an Ozonetel campaign, so
   * the push button, its warning and the upload history do not apply.
   */
  protected readonly isWhatsApp = computed<boolean>(() => this.dashboard()?.channel === 'WhatsApp');

  /** True when the campaign has no Ozonetel campaign name — a push would be rejected. */
  protected readonly needsOzonetelName = computed<boolean>(() => {
    const detail = this.detail();
    return detail != null && !detail.ozonetelCampaignName && !this.isWhatsApp();
  });

  // Target states, resolved from the campaign's stored state ids. The candidate
  // pickers are restricted to these so an operator can only tick candidates the
  // campaign can actually target — the server applies the same filter.
  private readonly stateNameById = signal<Map<number, string>>(new Map());

  protected readonly campaignStateNames = computed<string[]>(() => {
    const ids = this.detail()?.stateIds ?? [];
    const map = this.stateNameById();
    return ids.map((id) => map.get(id)).filter((n): n is string => !!n);
  });

  private loadStates(): void {
    this.states.getStates().subscribe({
      next: (res) => {
        this.stateNameById.set(new Map((res.data ?? []).map((s) => [s.stateId, s.stateName])));
      },
    });
  }

  // --- Campaign analytics ---------------------------------------------------
  // Per-campaign drill-down of the dashboard insights: this page IS the campaign
  // filter, so only a state filter is offered — restricted to the campaign's own
  // target states (other states cannot have data for this campaign).
  protected readonly analyticsStateId = signal<string>('');
  protected readonly campaignInsights = signal<FormInsights | null>(null);
  protected readonly analyticsLoading = signal(false);

  /** {id, name} options for the analytics state filter — the campaign's targets only. */
  protected readonly analyticsStateOptions = computed(() => {
    const map = this.stateNameById();
    return (this.detail()?.stateIds ?? [])
      .map((id) => ({ stateId: id, stateName: map.get(id) ?? `#${id}` }))
      .sort((a, b) => a.stateName.localeCompare(b.stateName));
  });

  protected loadCampaignAnalytics(): void {
    this.analyticsLoading.set(true);
    const stateId = this.analyticsStateId() ? Number(this.analyticsStateId()) : null;
    this.dashboardApi.getFormInsights(stateId, this.campaignId).subscribe({
      next: (res) => {
        this.campaignInsights.set(res.data ?? null);
        this.analyticsLoading.set(false);
      },
      error: () => {
        this.campaignInsights.set(null);
        this.analyticsLoading.set(false);
      },
    });
  }

  /** Chart.js polar-area: this campaign's submissions by fill-in language. */
  protected readonly languagePolar = computed<ChartConfiguration<'polarArea'>['data']>(() => {
    const points = this.campaignInsights()?.responsesByLanguage ?? [];
    return {
      labels: points.map((p) => p.label),
      datasets: [{ data: points.map((p) => p.value) }],
    };
  });

  /**
   * Chart.js polar-area: forms filled across ALL campaigns (state-scoped), with
   * THIS campaign's wedge highlighted so its standing is visible at a glance.
   */
  protected readonly comparePolar = computed<ChartConfiguration<'polarArea'>['data']>(() => {
    const points = this.campaignInsights()?.responsesByCampaign ?? [];
    return {
      labels: points.map((p) => p.label),
      datasets: [{
        data: points.map((p) => p.value),
        backgroundColor: points.map((p) =>
          p.campaignId === this.campaignId ? 'rgba(37, 99, 235, 0.85)' : 'rgba(148, 163, 184, 0.35)'),
        borderColor: points.map((p) =>
          p.campaignId === this.campaignId ? 'rgb(37, 99, 235)' : 'rgb(148, 163, 184)'),
      }],
    };
  });

  protected readonly polarOptions: ChartConfiguration<'polarArea'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'right', labels: { boxWidth: 12 } } },
  };

  /** Responses by state within this campaign, as plain chart points. */
  protected readonly campaignStateChart = computed(() =>
    (this.campaignInsights()?.responsesByState ?? []).map((s) => ({ label: s.label, value: s.value })),
  );

  // Non-responder review: candidates who never submitted an earlier campaign's
  // form are held back by default, and the operator ticks any to re-include.
  protected readonly preview = signal<CampaignPushPreview | null>(null);
  protected readonly previewLoading = signal(false);
  protected readonly includedPendingRefs = signal<string[]>([]);

  /** Already-pushed candidates the operator has deliberately ticked to send again. */
  protected readonly repushRefs = signal<string[]>([]);

  /**
   * The candidates this campaign can push, as resolved by the server before any
   * manual narrowing — the picker's universe. Captured from the first unnarrowed
   * preview and held while the panel is open: recomputing it from a narrowed
   * preview would shrink the list to whatever is currently ticked, leaving no way
   * back. Null until that first preview arrives.
   */
  protected readonly audienceRefs = signal<string[] | null>(null);

  protected openOzonetel(): void {
    this.pushError.set(null);
    this.pushResult.set(null);
    this.ozonetelSelectedRefs.set([]);
    this.includedPendingRefs.set([]);
    this.repushRefs.set([]);
    this.audienceRefs.set(null);
    this.ozonetelPickerOpen.set(true);
    this.ozonetelOpen.set(true);
    this.loadPreview();
  }

  protected closeOzonetel(): void {
    this.ozonetelOpen.set(false);
  }

  /**
   * Whether the execute dialog runs through the shared audience review (follow-up
   * rule, already-sent hold-back, earlier non-responders) like the Ozonetel push
   * does. WhatsApp today; SMS joins once its send path moves onto the audience
   * service — this is the one switch to flip on the client.
   */
  protected readonly usesAudience = computed<boolean>(() => this.dashboard()?.channel === 'WhatsApp');

  /** The manual narrowing of whichever dialog is open — push or send. */
  private currentSelection(): string[] {
    return this.executeOpen() ? this.selectedRefs() : this.ozonetelSelectedRefs();
  }

  /** Re-resolves the preview whenever the manual selection changes. */
  protected loadPreview(): void {
    const selected = this.currentSelection();
    this.previewLoading.set(true);
    this.api.getAudiencePreview(this.campaignId, { referenceIds: selected }).subscribe({
      next: (res) => {
        this.preview.set(res.data ?? null);

        // The unnarrowed preview defines what this campaign may contact at all:
        // the three buckets together are the audience, held-back candidates
        // included — they are eligible, they just need their own tick to send.
        if (res.data && selected.length === 0) {
          this.audienceRefs.set([
            ...res.data.included.map((c) => c.referenceId),
            ...res.data.excludedPending.map((c) => c.referenceId),
            ...res.data.excludedAlreadyPushed.map((c) => c.referenceId),
          ]);
        }

        // Drop any ticks for candidates no longer in the held-back lists.
        const stillPending = new Set((res.data?.excludedPending ?? []).map((c) => c.referenceId));
        this.includedPendingRefs.update((refs) => refs.filter((r) => stillPending.has(r)));
        const stillPushed = new Set((res.data?.excludedAlreadyPushed ?? []).map((c) => c.referenceId));
        this.repushRefs.update((refs) => refs.filter((r) => stillPushed.has(r)));
        this.previewLoading.set(false);
      },
      error: () => {
        this.preview.set(null);
        this.previewLoading.set(false);
      },
    });
  }

  /**
   * Candidates that will actually be contacted: the default set, plus any
   * re-included non-responders, plus any already-contacted candidates ticked to
   * send again. The tick lists themselves are edited inside the review component.
   */
  protected readonly pushCount = computed(() => {
    const p = this.preview();
    return p ? p.included.length + this.includedPendingRefs().length + this.repushRefs().length : 0;
  });

  protected confirmPush(): void {
    this.pushing.set(true);
    this.pushError.set(null);
    this.api.pushToOzonetel(this.campaignId, {
      referenceIds: this.ozonetelSelectedRefs(),
      includePendingReferenceIds: this.includedPendingRefs(),
      includeAlreadyPushedReferenceIds: this.repushRefs(),
    }).subscribe({
      next: (res) => {
        this.pushing.set(false);
        if (res.success && res.data) {
          this.pushResult.set(res.data);
          this.ozonetelPickerOpen.set(false);
          this.loadUploads();
          this.loadRecipients();
        } else {
          this.pushError.set(res.message || 'Could not push to Ozonetel.');
        }
      },
      error: (err) => {
        this.pushing.set(false);
        this.pushError.set(err?.error?.message || 'Could not push to Ozonetel.');
      },
    });
  }

  protected loadUploads(): void {
    if (this.isWhatsApp()) {
      // Nothing is ever uploaded for a WhatsApp campaign; skip the request.
      this.uploads.set([]);
      return;
    }
    this.uploadsLoading.set(true);
    this.api.getOzonetelUploads(this.campaignId).subscribe({
      next: (res) => {
        this.uploads.set(res.data ?? []);
        this.uploadsLoading.set(false);
      },
      error: () => this.uploadsLoading.set(false),
    });
  }

  protected uploadStatusClass(status: string): string {
    const s = (status ?? '').toLowerCase();
    if (s === 'completed') return 'text-bg-success';
    if (s === 'failed') return 'text-bg-danger';
    return 'text-bg-secondary';
  }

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
      this.loadUploads();
      this.loadStates();
      this.loadCampaignAnalytics();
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
    // WhatsApp needs no template choice here: the server sends the gateway's
    // configured template (Ozonetel offers exactly one) with each candidate's link.

    if (this.usesAudience()) {
      // Same review step as the Ozonetel push: resolve the audience up front so
      // the operator sees who is included, who is held back, and can tick.
      this.preview.set(null);
      this.includedPendingRefs.set([]);
      this.repushRefs.set([]);
      this.audienceRefs.set(null);
      this.pickerOpen.set(true);
      this.loadPreview();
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

    // Audience-reviewed channels send exactly what the review showed: the default
    // set plus every ticked hold-back. The ticks travel with each batch so the
    // server, which re-applies the same rules, lets them through.
    const audience = this.usesAudience();
    const includePending = audience ? [...this.includedPendingRefs()] : null;
    const includeResend = audience ? [...this.repushRefs()] : null;
    const targets = audience
      ? [...(this.preview()?.included ?? []).map((c) => c.referenceId), ...(includePending ?? []), ...(includeResend ?? [])]
      : this.selectedRefs().length > 0 ? [...this.selectedRefs()] : [...this.allRefs()];

    if (targets.length === 0) {
      this.execError.set(audience
        ? 'Nobody to send to — every matching candidate is held back. Tick the ones to include, or widen the selection.'
        : 'No candidates available to send to.');
      return;
    }

    // WhatsApp: template, language and parameters are decided server-side from the
    // gateway's configured default, so nothing is sent for them.
    const params = channel === 'WhatsApp' || !this.execParams.trim()
      ? null
      : this.execParams.split(',').map((p) => p.trim()).filter(Boolean);
    const languageCode: string | null = null;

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
            includePendingReferenceIds: includePending,
            includeAlreadyPushedReferenceIds: includeResend,
            message: channel === 'SMS' ? this.execMessage : null,
            templateName: null,
            languageCode,
            parameters: params,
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
