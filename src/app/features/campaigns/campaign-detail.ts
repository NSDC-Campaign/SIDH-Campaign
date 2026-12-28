import { Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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
  CampaignRun,
  CampaignSmsCheck,
  CampaignSmsCount,
  CampaignSmsMessage,
  ExecuteCampaignRequest,
  CampaignSmsFile,
  CampaignPushPreview,
  CampaignRecipientQuery,
  GeneratedFormLink,
  DialerPushResult,
  DialerUpload,
} from '../../core/models/campaign.models';
import { WhatsAppTemplate } from '../../core/models/whatsapp.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { PolarChart, PolarPoint } from '../../shared/charts/polar-chart/polar-chart';
import { StatCard } from '../../shared/charts/stat-card/stat-card';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { deviceIcon, devicePoints } from '../../shared/charts/device-groups';
import { BarChart } from '../../shared/charts/bar-chart/bar-chart';
import { LineChart } from '../../shared/charts/line-chart/line-chart';
import { CandidatePicker } from '../../shared/candidate-picker/candidate-picker';
import { EChart } from '../../shared/charts/echart/echart';
import { baseOption, categoryAxis, full, readChartTokens, valueAxis, OUTCOME_COLOURS } from '../../shared/charts/echart/chart-theme';
import { ThemeService } from '../../core/services/theme.service';
import type { EChartsOption } from 'echarts';
import { AudienceReview } from './audience-review/audience-review';
import { CampaignSkipped } from './campaign-skipped/campaign-skipped';

@Component({
  selector: 'app-campaign-detail',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, RouterLink, PortalNav, StatCard, DonutChart, BarChart, LineChart, CandidatePicker, AudienceReview, PolarChart, EChart, CampaignSkipped],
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
  private readonly theme = inject(ThemeService);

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
  /** Bumped after a send or push so the Skipped candidates card reloads. */
  protected readonly skippedVersion = signal(0);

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
  /** The send dialog's "Select all" in the picker. */
  protected readonly selectedAll = signal(false);
  protected execMessage = '';
  protected execTemplate = '';
  protected execParams = '';

  // Background sending (SMS): the server sends the whole audience in batches; the page only shows progress, so it
  // can be closed and opened again at any time.
  private readonly destroyRef = inject(DestroyRef);
  protected readonly run = signal<CampaignRun | null>(null);
  protected readonly runBusy = signal(false);
  private runTimer: ReturnType<typeof setInterval> | null = null;

  // Push to the dialer: uploads phone + both personalized form URLs for every
  // candidate in the campaign's target states (optionally narrowed by the
  // picker). The dialer's agents then call the candidates.
  protected readonly pushOpen = signal(false);
  protected readonly pushing = signal(false);
  protected readonly pushResult = signal<DialerPushResult | null>(null);
  protected readonly pushError = signal<string | null>(null);

  /** The dialer's reasons for the batches it refused in the last push, each once. */
  protected readonly pushFailureReasons = computed(() => [
    ...new Set(
      (this.pushResult()?.uploads ?? [])
        .filter((u) => u.status === 'Failed' && !!u.errorMessage)
        .map((u) => u.errorMessage as string),
    ),
  ]);
  protected readonly pushPickerOpen = signal(false);
  protected readonly pushSelectedRefs = signal<string[]>([]);
  /** "Select all" in the push dialog's picker: the whole audience, pushed in chunks. */
  protected readonly pushAllSelected = signal(false);
  /** Progress of a push in chunks: candidates pushed so far, of how many. */
  protected readonly pushProgress = signal<{ done: number; total: number } | null>(null);
  protected readonly uploads = signal<DialerUpload[]>([]);
  protected readonly uploadsLoading = signal(false);

  /**
   * WhatsApp campaigns are sent by this app through the WhatsApp gateway (Tata Tele), one
   * message per candidate. They are never uploaded to a dialer campaign, so
   * the push button, its warning and the upload history do not apply.
   */
  protected readonly isWhatsApp = computed<boolean>(() => this.dashboard()?.channel === 'WhatsApp');

  /** SMS campaigns are sent by this app through the SMS gateway (Tata Tele) in the background, not through a dialer. */
  protected readonly isSms = computed<boolean>(() => this.dashboard()?.channel === 'SMS');

  /** True when the campaign has no dialer campaign ID (stored as dialerCampaignName) — a push would be rejected. */
  protected readonly needsDialerCampaign = computed<boolean>(() => {
    const detail = this.detail();
    return detail != null && !detail.dialerCampaignName && !this.isWhatsApp() && !this.isSms();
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

  /**
   * Forms filled across ALL campaigns (state-scoped), keyed by campaign so the
   * polar chart can highlight THIS campaign's wedge and show its standing at a glance.
   */
  protected readonly comparePolar = computed<PolarPoint[]>(() =>
    (this.campaignInsights()?.responsesByCampaign ?? []).map((p) => ({ label: p.label, value: p.value, id: p.campaignId })),
  );

  protected readonly deviceIcon = deviceIcon;

  /** Device used: candidates who opened the link, and candidates who filled the form themselves. */
  protected readonly opensByDevice = computed(() => devicePoints(this.campaignInsights()?.opensByDevice));
  protected readonly filledByDevice = computed(() => devicePoints(this.campaignInsights()?.responsesByDevice));

  /** Responses by state within this campaign, as plain chart points. */
  protected readonly campaignStateChart = computed(() =>
    (this.campaignInsights()?.responsesByState ?? []).map((s) => ({ label: s.label, value: s.value })),
  );

  // Non-responder review: candidates who never submitted an earlier campaign's
  // form are held back by default, and the operator ticks any to re-include.
  protected readonly preview = signal<CampaignPushPreview | null>(null);
  protected readonly previewLoading = signal(false);
  protected readonly includedPendingRefs = signal<string[]>([]);

  /** "Include all" on the didn't-respond group: every earlier-campaign non-responder, not only the names shown. */
  protected readonly includeAllPending = signal(false);

  /** How many non-responders are let through: the whole group with "Include all", otherwise the ticks. */
  protected readonly pendingIncludedCount = computed(() => {
    const p = this.preview();
    return this.includeAllPending() ? (p?.excludedPendingCount ?? p?.excludedPending.length ?? 0) : this.includedPendingRefs().length;
  });

  /** Already-pushed candidates the operator has deliberately ticked to send again. */
  protected readonly repushRefs = signal<string[]>([]);

  /** Candidates whose number is flagged as wrong, ticked to send to anyway. */
  protected readonly wrongNumberRefs = signal<string[]>([]);

  protected openPush(): void {
    this.pushError.set(null);
    this.pushResult.set(null);
    this.pushProgress.set(null);
    this.pushSelectedRefs.set([]);
    this.pushAllSelected.set(false);
    this.includedPendingRefs.set([]);
    this.includeAllPending.set(false);
    this.repushRefs.set([]);
    this.wrongNumberRefs.set([]);
    this.pushPickerOpen.set(true);
    this.pushOpen.set(true);
    this.loadPreview();
  }

  protected closePush(): void {
    this.pushOpen.set(false);
    // Something was pushed: the counts, charts and lists on the page are out of date.
    if (this.pushResult()) this.refreshPage();
  }

  /**
   * Reloads what a push or send changes (counts, charts, recipients, uploads, analytics) without the full-page
   * "Loading campaign…" spinner, so the page stays where it was.
   */
  protected refreshPage(): void {
    this.loadDashboard(true);
    this.loadDetail();
    this.loadRecipients();
    this.loadUploads();
    this.loadCampaignAnalytics();
    this.skippedVersion.update((v) => v + 1);
  }

  /**
   * Whether the execute dialog runs through the shared audience review (follow-up
   * rule, already-sent hold-back, earlier non-responders) like the dialer push
   * does. WhatsApp and SMS (SMS is then sent in the background by the server).
   */
  protected readonly usesAudience = computed<boolean>(() => this.isWhatsApp() || this.isSms());

  /** The manual narrowing of whichever dialog is open — push or send. "Select all" narrows nothing. */
  private currentSelection(): string[] {
    if (this.executeOpen()) return this.selectedAll() ? [] : this.selectedRefs();
    return this.pushAllSelected() ? [] : this.pushSelectedRefs();
  }

  /** The picker changed (ticks or "Select all"): resolve the review again. */
  protected onPushSelection(refs: string[]): void {
    this.pushSelectedRefs.set(refs);
    this.loadPreview();
  }

  protected onPushSelectAll(all: boolean): void {
    this.pushAllSelected.set(all);
    this.loadPreview();
  }

  /** The narrowing the review is made for, so its "didn't respond" list pages through the same candidates. */
  protected readonly reviewSelection = computed(() => this.currentSelection());

  /** Re-resolves the preview whenever the manual selection changes. */
  protected loadPreview(): void {
    const selected = this.currentSelection();
    // The push dialog asks for counts and the first names of each group only: with 1.2 lakh candidates the full
    // lists are tens of MB. The WhatsApp send still needs the full included list, so it asks for everything.
    const summary = !this.executeOpen() || !this.isWhatsApp();
    this.previewLoading.set(true);
    this.api.getAudiencePreview(this.campaignId, { referenceIds: selected, summary }).subscribe({
      next: (res) => {
        this.preview.set(res.data ?? null);

        // Drop any ticks for candidates no longer in the held-back lists. A long "didn't respond" group carries only
        // its first names here (the rest is paged from the server), so its ticks are checked only when it is complete.
        const pendingNames = res.data?.excludedPending ?? [];
        const pendingTotal = res.data?.excludedPendingCount ?? pendingNames.length;
        if (pendingNames.length >= pendingTotal) {
          const stillPending = new Set(pendingNames.map((c) => c.referenceId));
          this.includedPendingRefs.update((refs) => refs.filter((r) => stillPending.has(r)));
        }
        if (pendingTotal === 0) this.includeAllPending.set(false);
        const stillPushed = new Set((res.data?.excludedAlreadyPushed ?? []).map((c) => c.referenceId));
        this.repushRefs.update((refs) => refs.filter((r) => stillPushed.has(r)));
        const stillWrong = new Set((res.data?.excludedWrongNumber ?? []).map((c) => c.referenceId));
        this.wrongNumberRefs.update((refs) => refs.filter((r) => stillWrong.has(r)));
        this.previewLoading.set(false);
      },
      error: () => {
        this.preview.set(null);
        this.previewLoading.set(false);
      },
    });
  }

  /** Whether anything is chosen in the push dialog: ticked candidates, or "Select all". */
  protected readonly pushHasSelection = computed(() => this.pushAllSelected() || this.pushSelectedRefs().length > 0);

  /**
   * Candidates that will actually be pushed: of the selection, those included by default, plus any held-back ones
   * ticked in the review. Nothing selected pushes nobody.
   */
  protected readonly pushCount = computed(() => {
    const p = this.preview();
    if (!p || !this.pushHasSelection()) return 0;
    return (p.includedCount ?? p.included.length) + this.pendingIncludedCount() + this.repushRefs().length + this.wrongNumberRefs().length;
  });

  /**
   * Candidates one push call sends. The server's setting (Dialer:PushChunkSize, default 1,000) decides; the page learns
   * it from the first answer and assumes the default until then.
   */
  protected readonly pushChunkSize = signal(1000);

  /** How many push calls the selection will take. */
  protected readonly pushChunks = computed(() => Math.ceil(this.pushCount() / this.pushChunkSize()));

  /**
   * The send dialog's count (WhatsApp): the included candidates plus any held-back ones ticked back in. Unlike the push,
   * nothing narrowed there still means everyone the campaign targets.
   */
  protected readonly sendCount = computed(() => {
    const p = this.preview();
    return p ? (p.includedCount ?? p.included.length) + this.pendingIncludedCount() + this.repushRefs().length + this.wrongNumberRefs().length : 0;
  });

  /**
   * Pushes the selection in chunks (1,000 by default) with a progress bar, each call short enough to finish inside
   * Azure's 230-second limit for a request. With "Select all" the server takes the next chunk of the audience on each
   * call (those pushed drop out as "already pushed") until none remain; ticked candidates are sent a chunk at a time.
   */
  protected async confirmPush(): Promise<void> {
    if (!this.pushHasSelection() || this.pushing()) return;

    const total = this.pushCount();
    const selectAll = this.pushAllSelected();
    const ticks = [...this.pushSelectedRefs()];
    const includePending = [...this.includedPendingRefs()];
    const includeAllPending = this.includeAllPending();
    const includeResend = [...this.repushRefs()];
    const includeWrong = [...this.wrongNumberRefs()];
    let chunk = this.pushChunkSize();

    this.pushing.set(true);
    this.pushError.set(null);
    this.pushResult.set(null);
    this.pushProgress.set({ done: 0, total });

    let summary: DialerPushResult | null = null;
    // A safety stop well above what the selection needs, in case the dialer keeps refusing the same rows. Worked out
    // again once the server says its chunk size.
    let maxCalls = Math.ceil(Math.max(total, 1) / chunk) + 3;

    try {
      for (let call = 0; call < maxCalls; call++) {
        const referenceIds = selectAll ? [] : ticks.slice(call * chunk, (call + 1) * chunk);
        if (!selectAll && referenceIds.length === 0) break;

        const res = await firstValueFrom(this.api.pushToDialer(this.campaignId, {
          referenceIds,
          selectAll,
          includePendingReferenceIds: includePending,
          // Ticked "send again" only on the first call: after it they are already pushed, and sending the ticks again
          // would push them once per chunk.
          includeAlreadyPushedReferenceIds: call === 0 ? includeResend : [],
          includeAllPending,
          includeWrongNumberReferenceIds: includeWrong,
        }));

        if (!res.success || !res.data) {
          this.pushError.set(res.message || 'Could not push to the dialer.');
          break;
        }

        const d: DialerPushResult = res.data;
        if (selectAll && d.chunkSize && d.chunkSize !== chunk) {
          chunk = d.chunkSize;
          this.pushChunkSize.set(chunk);
          maxCalls = Math.ceil(Math.max(total, 1) / chunk) + 3;
        }
        const prev: DialerPushResult | null = summary;
        const next: DialerPushResult = prev === null
          ? d
          : {
              ...prev,
              totalCandidates: prev.totalCandidates + d.totalCandidates,
              queuedRows: prev.queuedRows + d.queuedRows,
              failedRows: prev.failedRows + d.failedRows,
              skippedNoPhone: selectAll ? d.skippedNoPhone : prev.skippedNoPhone + d.skippedNoPhone,
              uploads: [...prev.uploads, ...d.uploads],
              providerNote: d.providerNote ?? prev.providerNote,
              remaining: d.remaining,
            };
        summary = next;
        this.pushProgress.set({ done: next.queuedRows + next.failedRows, total: Math.max(total, next.queuedRows + next.failedRows) });

        // Done when nothing remains, or when a whole chunk was refused (the same rows would only be refused again).
        if (selectAll && ((d.remaining ?? 0) === 0 || d.queuedRows === 0)) break;

        // The server's count of what is left decides how many more calls there can be, not the total worked out when
        // the dialog opened (which can be out of date, or based on another chunk size).
        if (selectAll && d.remaining) {
          maxCalls = Math.max(maxCalls, call + 1 + Math.ceil(d.remaining / chunk) + 3);
        }
      }

      // Never stop quietly with candidates still to push: say so, so the operator knows to push again.
      const left = summary?.remaining ?? 0;
      if (selectAll && left > 0 && !this.pushError() && summary && summary.queuedRows > 0) {
        this.pushError.set(`Stopped after ${summary.queuedRows.toLocaleString()} queued with ${left.toLocaleString()} still to push. Push again to continue.`);
      }
    } catch (err: any) {
      // A later chunk finding nothing new to push is the end, not a failure.
      if (!summary) {
        this.pushError.set(err?.error?.message || 'Could not push to the dialer.');
      } else if ((summary.remaining ?? 0) > 0) {
        this.pushError.set(`Stopped after ${summary.queuedRows} queued: ${err?.error?.message || 'the dialer did not answer'}. Push again to continue.`);
      }
    } finally {
      this.pushing.set(false);
    }

    if (summary) {
      this.pushResult.set(summary);
      this.pushPickerOpen.set(false);
      this.loadUploads();
      this.loadRecipients();
      this.skippedVersion.update((v) => v + 1);
    }
  }

  protected loadUploads(): void {
    if (this.isWhatsApp()) {
      // Nothing is ever uploaded for a WhatsApp campaign; skip the request.
      this.uploads.set([]);
      return;
    }
    this.uploadsLoading.set(true);
    this.api.getDialerUploads(this.campaignId).subscribe({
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

  // Form links: generate encoded per-candidate URLs without
  // sending anything, for hand-off to an external campaign operator.
  protected readonly linksOpen = signal(false);
  protected readonly generatingLinks = signal(false);
  protected readonly generatedLinks = signal<GeneratedFormLink[]>([]);
  protected readonly linksError = signal<string | null>(null);
  protected readonly linkPickerOpen = signal(false);
  protected readonly linkSelectedRefs = signal<string[]>([]);
  protected readonly linkAllSelected = signal(false);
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
    (this.dashboard()?.recipientsByStatus ?? []).map((s) => ({ label: this.statusLabel(s.label), value: s.value })),
  );

  /** SMS has no delivery report, so "Sent" only means the gateway took it: shown as "Submitted". */
  protected statusLabel(status: string | null): string {
    return this.isSms() && status === 'Sent' ? 'Submitted' : status || '—';
  }

  /** "12.5%" of the people the SMS was submitted for. */
  protected ofSubmitted(count: number | undefined): string {
    const base = this.dashboard()?.submittedCount ?? 0;
    return base > 0 ? `${Math.round(((count ?? 0) / base) * 1000) / 10}% of submitted` : '';
  }

  /**
   * Agents' dialer calls by the disposition they chose. Red: the number is wrong (those candidates are flagged
   * and left out of later campaigns); green: the agent reached the candidate; amber: not reached this time.
   * The colours only illustrate — which dispositions flag a number is decided on the server.
   */
  protected readonly dispositionChartOpt = computed<EChartsOption>(() => {
    this.theme.theme();
    const t = readChartTokens();
    const rows = [...(this.dashboard()?.dialerCallsByDisposition ?? [])].sort((a, b) => b.value - a.value);
    const colourOf = (label: string): string => {
      const l = label.toLowerCase();
      if (/wrong|invalid|^wnu$|^innum$/.test(l)) return OUTCOME_COLOURS.bad;
      if (/answer|^ans$|interest|intrest|call back|^cbln$|^fqeef$/.test(l)) return OUTCOME_COLOURS.good;
      if (l === 'no disposition') return OUTCOME_COLOURS.neutral;
      return OUTCOME_COLOURS.waiting;
    };
    return {
      ...baseOption(t),
      legend: { show: false },
      grid: { left: 8, right: 40, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...(baseOption(t).tooltip as object),
        trigger: 'item',
        // The label comes from the dialer (an agent-facing list), so it is escaped before ECharts renders it as HTML.
        formatter: (p: any) =>
          `${String(p.name).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}<br/><b>${full(p.value)}</b> call(s)`,
      },
      xAxis: valueAxis(t, { minInterval: 1 }),
      yAxis: categoryAxis(t, rows.map((r) => r.label).reverse(), {
        axisLabel: { color: t.text, fontWeight: 600, width: 160, overflow: 'truncate' },
      }),
      series: [
        {
          name: 'Calls',
          type: 'bar',
          barMaxWidth: 18,
          itemStyle: { borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: 'right', color: t.text, fontWeight: 700 },
          data: rows.map((r) => ({ value: r.value, itemStyle: { color: colourOf(r.label) } })).reverse(),
        },
      ],
    };
  });

  protected readonly dispositionChartHeight = computed(
    () => `${Math.max(160, (this.dashboard()?.dialerCallsByDisposition?.length ?? 0) * 34 + 24)}px`,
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
    this.destroyRef.onDestroy(() => this.stopRunPolling());
    afterNextRender(() => {
      this.loadDashboard();
      this.loadDetail();
      this.loadRecipients();
      this.loadUploads();
      this.loadStates();
      this.loadCampaignAnalytics();
      this.loadRun();
      // Only the number for the header button: the server asks SIDH for the total in the campaign's states, so no
      // candidate list is downloaded just to count it.
      this.api.getCandidateCount(this.campaignId).subscribe({
        next: (res) => this.candidateCount.set(res.data?.inStates ?? null),
        error: () => this.candidateCount.set(null),
      });
    });
  }

  /**
   * Every candidate's reference ID, fetched only when a send without a selection needs them (SMS / IVRS). The page no
   * longer downloads the full list when it opens.
   */
  private async loadAllRefs(): Promise<string[]> {
    if (this.allRefs().length === 0) {
      const res = await firstValueFrom(this.sidh.getCandidates());
      this.allRefs.set((res.data ?? []).map((c) => c.referenceId));
    }

    return this.allRefs();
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
      this.flash('This SMS campaign has no template. Choose one with Edit on the Campaigns list, or create a new campaign if this one has already been started.', true);
      return;
    }
    this.execResult.set(null);
    this.execError.set(null);
    this.execMessage = '';
    this.execTemplate = '';
    this.execParams = '';
    this.pickerOpen.set(false);
    this.selectedRefs.set([]);
    this.selectedAll.set(false);
    this.resetProgress();
    this.largeConfirmText.set('');
    this.executeOpen.set(true);
    if (this.isSms()) this.loadSmsCheck();
    // WhatsApp needs no template choice here: the server sends the gateway's
    // configured template (the gateway offers exactly one) with each candidate's link.

    if (this.usesAudience()) {
      // Same review step as the dialer push: resolve the audience up front so
      // the operator sees who is included, who is held back, and can tick.
      this.preview.set(null);
      this.includedPendingRefs.set([]);
      this.includeAllPending.set(false);
      this.repushRefs.set([]);
      this.wrongNumberRefs.set([]);
      this.selectedAll.set(false);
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

    // SMS: one call starts the background send of the whole audience; the server applies the same rules as the review.
    // Asked once more first, with the message and the number of people: a file cannot be stopped after it is uploaded.
    if (this.isSms()) {
      if (this.smsConfirming()) this.startSmsRun();
      else this.confirmSms();
      return;
    }

    // Audience-reviewed channels send exactly what the review showed: the default
    // set plus every ticked hold-back. The ticks travel with each batch so the
    // server, which re-applies the same rules, lets them through.
    const audience = this.usesAudience();
    const includeAllPending = this.includeAllPending();
    // With "Include all" the send needs every non-responder'"'"'s ID: the WhatsApp review holds the full list.
    const includePending = audience
      ? (includeAllPending ? (this.preview()?.excludedPending ?? []).map((c) => c.referenceId) : [...this.includedPendingRefs()])
      : null;
    const includeResend = audience ? [...this.repushRefs()] : null;
    const includeWrong = audience ? [...this.wrongNumberRefs()] : null;
    const targets = audience
      ? [...(this.preview()?.included ?? []).map((c) => c.referenceId), ...(includePending ?? []), ...(includeResend ?? []), ...(includeWrong ?? [])]
      : this.selectedRefs().length > 0 ? [...this.selectedRefs()] : [...(await this.loadAllRefs().catch(() => []))];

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
            includeAllPending: audience && includeAllPending,
            includeWrongNumberReferenceIds: includeWrong,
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
      this.refreshPage();
    } catch (err: any) {
      this.execError.set(err?.error?.message || 'Execution failed.');
    } finally {
      this.executing.set(false);
    }
  }

  // --- Background sending (SMS) ---------------------------------------------

  /** The message this campaign sends and anything that stops it; loaded when the dialog opens. */
  protected readonly smsCheck = signal<CampaignSmsCheck | null>(null);
  protected readonly smsCheckLoading = signal(false);
  /** The dialog's second step: the final confirmation. */
  protected readonly smsConfirming = signal(false);
  protected readonly testNumber = signal('');
  protected readonly testBusy = signal(false);
  protected readonly testResult = signal<{ ok: boolean; text: string } | null>(null);

  /** The files in sending order, asked for when the confirmation opens. */
  protected readonly smsCount = signal<CampaignSmsCount | null>(null);
  protected readonly smsCountLoading = signal(false);
  private readonly smsLanguage = signal<string | null>(null);
  /** The language tab on screen. */
  protected readonly smsMessage = computed<CampaignSmsMessage | null>(() => {
    const messages = this.smsCheck()?.messages ?? [];
    return messages.find((m) => m.language === this.smsLanguage()) ?? messages[0] ?? null;
  });
  /** Languages a test SMS went out in from this window. */
  private readonly testedLanguages = signal<string[]>([]);
  protected readonly untestedLanguages = computed(() =>
    (this.smsCheck()?.messages ?? []).filter((m) => !this.testedLanguages().includes(m.language)).map((m) => m.languageName).join(', '),
  );

  protected showSmsLanguage(code: string): void {
    this.smsLanguage.set(code);
    this.testResult.set(null);
  }

  /** The final confirmation, with the full plan of files. */
  private confirmSms(): void {
    if (this.smsCountLoading()) return;
    if (!this.smsCheck()?.byFile) {
      this.smsConfirming.set(true);
      return;
    }
    this.execError.set(null);
    this.smsCountLoading.set(true);
    const failed = (message?: string) => {
      this.smsCountLoading.set(false);
      this.execError.set(message || 'The people could not be counted. Please try again.');
    };
    this.api.countSms(this.campaignId, this.smsRequest()).subscribe({
      next: (res) => {
        if (!res.success || !res.data) return failed(res.message);
        this.smsCountLoading.set(false);
        this.smsCount.set(res.data);
        this.smsConfirming.set(true);
      },
      error: (err) => failed(err?.error?.message),
    });
  }

  private loadSmsCheck(): void {
    this.smsConfirming.set(false);
    this.testNumber.set('');
    this.testResult.set(null);
    this.testedLanguages.set([]);
    this.smsLanguage.set(null);
    this.smsCount.set(null);
    this.smsCheck.set(null);
    this.smsCheckLoading.set(true);
    const failed = (message?: string) => {
      this.smsCheckLoading.set(false);
      this.execError.set(message || 'The SMS could not be checked. Close this window and try again.');
    };
    this.api.checkSms(this.campaignId).subscribe({
      next: (res) => {
        if (!res.success || !res.data) return failed(res.message);
        this.smsCheckLoading.set(false);
        this.smsCheck.set(res.data);
      },
      error: (err) => failed(err?.error?.message),
    });
  }

  protected sendTest(): void {
    const number = this.testNumber().trim();
    const message = this.smsMessage();
    if (!number || !message || this.testBusy()) return;
    this.testBusy.set(true);
    this.testResult.set(null);
    this.api.sendTestSms(this.campaignId, number, message.language).subscribe({
      next: (res) => {
        this.testBusy.set(false);
        if (res.success) this.testedLanguages.update((l) => [...l, message.language]);
        this.testResult.set({ ok: res.success, text: res.message || (res.success ? 'Test SMS sent.' : 'The test SMS was not sent.') });
      },
      error: (err) => {
        this.testBusy.set(false);
        this.testResult.set({ ok: false, text: err?.error?.message || 'The test SMS was not sent.' });
      },
    });
  }

  /** The operator checked an unconfirmed file on the Tata Tele portal. */
  protected resolveFile(file: CampaignSmsFile, wasSent: boolean): void {
    const r = this.run();
    if (!r) return;
    const people = file.peopleCount.toLocaleString('en-IN');
    const goesOn = r.status === 'Halted' ? ' Sending then carries on by itself.' : '';
    const question = wasSent
      ? `Does the Tata Tele portal show file ${file.fileNumber}? Its ${people} people are marked as sent and will not be sent to again.${goesOn}`
      : `Are you sure file ${file.fileNumber} is NOT on the Tata Tele portal? If it was sent after all, its ${people} people get the SMS twice.${goesOn}`;
    if (!confirm(question)) return;
    this.runBusy.set(true);
    this.api.resolveSmsFile(this.campaignId, r.runId, file.fileId, wasSent).subscribe({
      next: (res) => {
        this.runBusy.set(false);
        this.flash(res.message || 'Done.', !res.success);
        this.loadRun();
        this.refreshPage();
      },
      error: (err) => {
        this.runBusy.set(false);
        this.flash(err?.error?.message || 'That did not work. Please try again.', true);
        this.loadRun();
      },
    });
  }

  /** An upload with no clear answer: Resume waits until the operator has said whether it was sent. */
  protected readonly hasUnconfirmedFile = computed(() => this.run()?.files?.some((f) => f.status === 'Unconfirmed') ?? false);

  protected fileClass(status: string): string {
    switch (status) {
      case 'Submitted': return 'text-bg-success';
      case 'Unconfirmed': return 'text-bg-warning';
      case 'Failed': return 'text-bg-danger';
      default: return 'text-bg-primary';
    }
  }

  /** An SMS send to at least this many people needs the number typed in before it starts. */
  protected readonly largeSendThreshold = 10000;
  protected readonly largeConfirmText = signal('');
  /** Who gets the SMS: the plan's total once it is there (it leaves out those without a number or a language). */
  protected readonly smsPeople = computed(() => this.smsCount()?.people ?? this.sendCount());
  protected readonly needsLargeConfirm = computed(() => this.isSms() && this.smsPeople() >= this.largeSendThreshold);
  /** True when no typed confirmation is needed, or the typed number matches the count (commas and spaces ignored). */
  protected readonly largeConfirmed = computed(
    () => !this.needsLargeConfirm() || this.largeConfirmText().replace(/\D/g, '') === String(this.smsPeople()),
  );

  /**
   * Starts the background send with the dialog's choices: the ticked candidates, or everyone when none are ticked
   * (or "Select all"), plus the held-back candidates ticked back in.
   */
  /** Who the send goes to, as ticked in the window. */
  private smsRequest(): ExecuteCampaignRequest {
    const ticked = this.selectedRefs();
    const all = this.selectedAll() || ticked.length === 0;
    const includeAllPending = this.includeAllPending();
    return {
      selectAll: all,
      referenceIds: all ? [] : ticked,
      includePendingReferenceIds: includeAllPending ? [] : [...this.includedPendingRefs()],
      includeAllPending,
      includeAlreadyPushedReferenceIds: [...this.repushRefs()],
      includeWrongNumberReferenceIds: [...this.wrongNumberRefs()],
    };
  }

  private startSmsRun(): void {
    if (!this.largeConfirmed()) return;
    this.execError.set(null);
    this.executing.set(true);
    this.api.startRun(this.campaignId, this.smsRequest()).subscribe({
      next: (res) => {
        this.executing.set(false);
        if (res.success && res.data) {
          this.run.set(res.data);
          this.executeOpen.set(false);
          this.flash(res.message || 'Sending started.');
          this.loadDashboard(true);
          this.pollRun();
        } else {
          this.execError.set(res.message || 'Sending could not be started.');
        }
      },
      error: (err) => {
        this.executing.set(false);
        this.execError.set(err?.error?.message || 'Sending could not be started.');
      },
    });
  }

  protected loadRun(): void {
    this.api.getCurrentRun(this.campaignId).subscribe({
      next: (res) => {
        const before = this.run();
        const wasActive = before?.isActive ?? false;
        this.run.set(res.data ?? null);
        // Another file went out: the figures below follow.
        if (res.data?.isActive && before && res.data.sent !== before.sent) this.loadDashboard(true);
        // A file already being uploaded finishes even after Stop, so its result is still waited for.
        if (res.data?.isActive || res.data?.files?.some((f) => f.status === 'Uploading')) {
          this.pollRun();
        } else {
          this.stopRunPolling();
          // Just finished: the recipient figures on the page have changed.
          if (wasActive) this.refreshPage();
        }
      },
      error: () => this.stopRunPolling(),
    });
  }

  /** Refreshes the progress every 4 seconds while a send is active. */
  private pollRun(): void {
    if (this.runTimer) return;
    this.runTimer = setInterval(() => this.loadRun(), 4000);
  }

  private stopRunPolling(): void {
    if (this.runTimer) {
      clearInterval(this.runTimer);
      this.runTimer = null;
    }
  }

  protected changeRun(action: 'pause' | 'resume' | 'stop'): void {
    const r = this.run();
    if (!r) return;
    if (action === 'stop' && !confirm('Stop sending this campaign? A file already uploaded still goes out. Those already sent will not be sent again if you start a new send.')) return;
    this.runBusy.set(true);
    this.api.changeRun(this.campaignId, r.runId, action).subscribe({
      next: (res) => {
        this.runBusy.set(false);
        if (res.data) this.run.set(res.data);
        this.flash(res.message || 'Done.', !res.success);
        if (res.data?.isActive) this.pollRun();
      },
      error: (err) => {
        this.runBusy.set(false);
        this.flash(err?.error?.message || 'That did not work. Please try again.', true);
      },
    });
  }

  /** Bootstrap colour for the send's status. */
  protected runClass(status: string): string {
    switch (status) {
      case 'Running': return 'text-bg-primary';
      case 'Paused': return 'text-bg-warning';
      case 'Halted': return 'text-bg-danger';
      case 'Completed': return 'text-bg-success';
      default: return 'text-bg-secondary';
    }
  }

  /** Quiet: refresh in place, keeping the page (and the current figures if the refresh fails) on screen. */
  protected loadDashboard(quiet = false): void {
    if (!quiet) {
      this.loading.set(true);
      this.error.set(null);
    }
    this.api.getDashboard(this.campaignId).subscribe({
      next: (res) => {
        this.dashboard.set(res.data);
        this.loading.set(false);
      },
      error: () => {
        if (!quiet) this.error.set('Could not load the campaign.');
        this.loading.set(false);
      },
    });
  }

  protected loadRecipients(): void {
    this.recipientsLoading.set(true);
    const status = this.recipientsQuery.deliveryStatus?.trim();
    const query = this.isSms() && status?.toLowerCase() === 'submitted' ? { ...this.recipientsQuery, deliveryStatus: 'Sent' } : this.recipientsQuery;
    this.api.getRecipients(this.campaignId, query).subscribe({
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
