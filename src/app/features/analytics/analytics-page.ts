import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AnalyticsService } from '../../core/services/analytics.service';
import { ThemeService } from '../../core/services/theme.service';
import {
  ANALYTICS_CHANNELS,
  AnalyticsCampaignOption,
  AnalyticsChannel,
  AnalyticsDashboard,
  AnalyticsFilter,
  AnalyticsKpis,
  AnalyticsOption,
} from '../../core/models/analytics.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { EChart, EChartClick } from '../../shared/charts/echart/echart';
import { CHANNEL_COLOURS, compact, full, readChartTokens } from '../../shared/charts/echart/chart-theme';
import * as charts from './analytics-charts';
import { StateCentres, indiaMapOption, loadIndiaMap } from './analytics-map';

type Tab = 'overview' | 'states' | 'map' | 'channels' | 'calls';
type Preset = 'today' | '7d' | '30d' | '90d' | '365d' | 'all';

/** Filters set by clicking a chart. They narrow the global filters and are cleared on their own. */
interface Drill {
  state?: { id: number; name: string };
  channel?: { key: AnalyticsChannel; label: string };
  campaign?: { id: number; name: string };
}

interface KpiCard {
  key: keyof AnalyticsKpis;
  label: string;
  hint: string;
  icon: string;
  tone: string;
  percent?: boolean;
  /** A rise is bad news (failures, people not responding). */
  lowerIsBetter?: boolean;
}

const KPI_CARDS: KpiCard[] = [
  { key: 'campaigns', label: 'Campaigns', hint: 'Created in the period', icon: 'bi-megaphone', tone: 'primary' },
  { key: 'targeted', label: 'Candidates targeted', hint: 'Unique people', icon: 'bi-people', tone: 'info' },
  { key: 'initiated', label: 'Messages / calls', hint: 'Communications initiated', icon: 'bi-send', tone: 'violet' },
  { key: 'delivered', label: 'Delivered / connected', hint: 'Messages delivered, calls answered', icon: 'bi-check2-all', tone: 'success' },
  { key: 'responded', label: 'Responded', hint: 'Unique people who completed the form', icon: 'bi-chat-square-heart', tone: 'success' },
  { key: 'nonResponded', label: 'Not responded', hint: 'Targeted, no completed form', icon: 'bi-hourglass-split', tone: 'warning', lowerIsBetter: true },
  { key: 'responseRate', label: 'Response rate', hint: 'Responded ÷ targeted (unique)', icon: 'bi-graph-up-arrow', tone: 'primary', percent: true },
  { key: 'failed', label: 'Failed communications', hint: 'Not delivered or call failed', icon: 'bi-exclamation-octagon', tone: 'danger', lowerIsBetter: true },
];

const PRESETS: { key: Preset; label: string; days: number | null }[] = [
  { key: 'today', label: 'Today', days: 0 },
  { key: '7d', label: '7 days', days: 6 },
  { key: '30d', label: '30 days', days: 29 },
  { key: '90d', label: 'Quarter', days: 89 },
  { key: '365d', label: 'Year', days: 364 },
  { key: 'all', label: 'All time', days: null },
];

/** yyyy-MM-dd for a local date. */
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return isoDate(d);
}

/**
 * Campaign analytics: KPIs and charts for campaigns created in a date range, filtered by state, channel and campaign.
 * One request per change (the API aggregates everything). Clicking a state, channel or campaign in a chart narrows
 * the whole page to it; the drill-down bar shows what is applied and removes it. Charts with no data are hidden.
 */
@Component({
  selector: 'app-analytics-page',
  imports: [DatePipe, FormsModule, RouterLink, PortalNav, EChart],
  templateUrl: './analytics-page.html',
  styleUrls: ['./analytics-page.scss', './analytics-cards.scss', './analytics-map.scss'],
  host: { '(document:click)': 'onDocumentClick($event)' },
})
export class AnalyticsPage {
  private readonly api = inject(AnalyticsService);
  private readonly theme = inject(ThemeService);
  private request: Subscription | null = null;

  protected readonly kpiCards = KPI_CARDS.filter((c) => charts.SHOW_DELIVERED || c.key !== 'delivered');
  protected readonly presets = PRESETS;
  protected readonly channelChoices = ANALYTICS_CHANNELS;
  protected readonly compact = compact;
  protected readonly full = full;
  protected readonly channelColours = CHANNEL_COLOURS;

  // ---- filter bar (what the user is editing)
  protected readonly from = signal<string>(daysAgo(89));
  protected readonly to = signal<string>(isoDate(new Date()));
  protected readonly preset = signal<Preset | null>('90d');
  protected readonly stateIds = signal<number[]>([]);
  protected readonly channels = signal<AnalyticsChannel[]>([]);
  protected readonly campaignId = signal<number | null>(null);
  protected readonly stateMenuOpen = signal(false);
  protected readonly stateSearch = signal('');
  private readonly stateMenu = viewChild<ElementRef<HTMLElement>>('stateMenu');

  // ---- what was applied, plus chart drill-down
  private readonly applied = signal<AnalyticsFilter>(this.draft());
  protected readonly drill = signal<Drill>({});
  protected readonly dirty = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.applied()));

  // ---- data
  protected readonly data = signal<AnalyticsDashboard | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly stateOptions = signal<AnalyticsOption[]>([]);
  protected readonly campaignOptions = signal<AnalyticsCampaignOption[]>([]);

  // ---- view
  protected readonly tab = signal<Tab>('overview');
  protected readonly grain = signal<charts.Grain>('day');
  protected readonly allStates = signal(false);
  protected readonly funnelChannel = signal<AnalyticsChannel | null>(null);

  // ---- map: the boundaries file is fetched the first time the Map tab opens
  protected readonly mapCentres = signal<StateCentres | null>(null);
  protected readonly mapError = signal<string | null>(null);
  /** Zoom and drag are off until asked for, so scrolling the page over the map still scrolls the page. */
  protected readonly mapRoam = signal(false);
  /** Bumped by "Reset view": a new option object puts the map back to its starting zoom. */
  private readonly mapView = signal(0);
  /** Phone width: the map uses its compact layout. */
  private readonly narrowQuery = matchMedia('(max-width: 575.98px)');
  private readonly narrow = signal(this.narrowQuery.matches);

  constructor() {
    this.load();
    effect(() => {
      if (this.tab() === 'map' && !this.mapCentres() && !this.mapError()) this.loadMap();
    });
    const onWidth = (e: MediaQueryListEvent) => this.narrow.set(e.matches);
    this.narrowQuery.addEventListener('change', onWidth);
    inject(DestroyRef).onDestroy(() => this.narrowQuery.removeEventListener('change', onWidth));
  }

  // ------------------------------------------------------------------ filters

  private draft(): AnalyticsFilter {
    return {
      from: this.preset() === 'all' ? null : this.from() || null,
      to: this.preset() === 'all' ? null : this.to() || null,
      stateIds: [...this.stateIds()].sort((a, b) => a - b),
      channels: [...this.channels()],
      campaignId: this.campaignId(),
    };
  }

  /** The global filters narrowed by whatever was clicked in a chart. */
  private effective(): AnalyticsFilter {
    const f = this.applied();
    const d = this.drill();
    return {
      ...f,
      stateIds: d.state ? [d.state.id] : f.stateIds,
      channels: d.channel ? [d.channel.key] : f.channels,
      campaignId: d.campaign ? d.campaign.id : f.campaignId,
    };
  }

  protected choosePreset(key: Preset): void {
    const p = PRESETS.find((x) => x.key === key)!;
    this.preset.set(key);
    if (p.days != null) {
      this.from.set(daysAgo(p.days));
      this.to.set(isoDate(new Date()));
    }
    this.apply();
  }

  protected onDateChange(which: 'from' | 'to', value: string): void {
    (which === 'from' ? this.from : this.to).set(value);
    this.preset.set(null);
  }

  protected apply(): void {
    if (this.preset() !== 'all' && this.from() && this.to() && this.from() > this.to()) {
      this.error.set('The start date must be on or before the end date.');
      return;
    }
    this.applied.set(this.draft());
    this.stateMenuOpen.set(false);
    this.load();
  }

  protected reset(): void {
    this.from.set(daysAgo(89));
    this.to.set(isoDate(new Date()));
    this.preset.set('90d');
    this.stateIds.set([]);
    this.channels.set([]);
    this.campaignId.set(null);
    this.drill.set({});
    this.apply();
  }

  /** An empty list means every channel, so turning one off starts from all of them; ticking every one empties it again. */
  protected toggleChannel(key: AnalyticsChannel): void {
    const all = ANALYTICS_CHANNELS.map((c) => c.key);
    const current = this.channels().length === 0 ? all : this.channels();
    const next = current.includes(key) ? current.filter((c) => c !== key) : [...current, key];
    this.channels.set(next.length === 0 || next.length === all.length ? [] : next);
  }

  protected channelOn(key: AnalyticsChannel): boolean {
    const current = this.channels();
    return current.length === 0 || current.includes(key);
  }

  // ---- state picker
  protected readonly filteredStates = computed(() => {
    const q = this.stateSearch().trim().toLowerCase();
    return this.stateOptions().filter((s) => !q || s.name.toLowerCase().includes(q));
  });

  protected readonly stateSummary = computed(() => {
    const ids = this.stateIds();
    if (ids.length === 0) return 'All states';
    if (ids.length === 1) return this.stateOptions().find((s) => s.id === ids[0])?.name ?? '1 state';
    return `${ids.length} states`;
  });

  protected toggleState(id: number): void {
    const ids = this.stateIds();
    this.stateIds.set(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  }

  protected allStatesSelected(): boolean {
    return this.stateIds().length === 0;
  }

  protected onDocumentClick(event: Event): void {
    const menu = this.stateMenu()?.nativeElement;
    if (this.stateMenuOpen() && menu && !menu.contains(event.target as Node)) this.stateMenuOpen.set(false);
  }

  // ---- drill-down from charts
  protected drillState(click: EChartClick): void {
    const row = this.data()?.states.find((s) => s.stateName === click.name);
    if (!row || row.stateId == null) return;
    this.drill.update((d) => ({ ...d, state: { id: row.stateId!, name: row.stateName } }));
    this.load();
  }

  protected drillChannel(click: EChartClick): void {
    const row = this.data()?.channels.find((c) => c.label === click.name);
    if (!row || row.channel === 'FormLink') return;
    this.drill.update((d) => ({ ...d, channel: { key: row.channel, label: row.label } }));
    this.load();
  }

  protected drillCampaign(click: EChartClick): void {
    const rows = this.data()?.topCampaigns ?? [];
    const row = rows[rows.length - 1 - click.dataIndex];
    if (!row) return;
    this.drill.update((d) => ({ ...d, campaign: { id: row.campaignId, name: row.campaignName } }));
    this.load();
  }

  /** A click on a state's shape names the state; a click on its pie names the channel and carries the state as the series. */
  protected drillMap(click: EChartClick): void {
    const isPie = this.states().some((s) => s.stateName === click.seriesName);
    this.drillState({ ...click, name: isPie ? click.seriesName! : click.name });
  }

  protected clearDrill(part?: keyof Drill): void {
    this.drill.update((d) => {
      if (!part) return {};
      const next = { ...d };
      delete next[part];
      return next;
    });
    this.load();
  }

  protected readonly hasDrill = computed(() => Object.keys(this.drill()).length > 0);

  // ------------------------------------------------------------------ loading

  protected load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.getDashboard(this.effective()).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (!res.success || !res.data) {
          this.error.set(res.message || 'The analytics could not be loaded.');
          return;
        }
        this.data.set(res.data);
        if (this.stateOptions().length === 0) this.stateOptions.set(res.data.stateOptions);
        this.campaignOptions.set(res.data.campaignOptions);
        this.ensureVisibleTab();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'The analytics could not be loaded. Please try again.');
      },
    });
  }

  // ------------------------------------------------------------------ KPIs

  protected kpiValue(card: KpiCard): string {
    const k = this.data()?.kpis;
    if (!k) return '—';
    const v = k[card.key];
    return card.percent ? `${v}%` : compact(v);
  }

  protected kpiTitle(card: KpiCard): string {
    const k = this.data()?.kpis;
    return k && !card.percent ? full(k[card.key]) : '';
  }

  /** Change against the previous period of the same length; null when there is nothing to compare. */
  protected kpiChange(card: KpiCard): { text: string; good: boolean; up: boolean } | null {
    const d = this.data();
    if (!d?.previousKpis) return null;
    const now = d.kpis[card.key];
    const before = d.previousKpis[card.key];
    if (!before) return null;
    const pct = card.percent ? now - before : ((now - before) * 100) / before;
    if (!Number.isFinite(pct)) return null;
    const up = pct >= 0;
    const text = card.percent ? `${up ? '+' : ''}${pct.toFixed(1)} pts` : `${up ? '+' : ''}${pct.toFixed(1)}%`;
    return { text, up, good: card.lowerIsBetter ? !up : up };
  }

  // ------------------------------------------------------------------ charts (rebuilt when data or theme change)

  private readonly tokens = computed(() => {
    this.theme.theme();
    return readChartTokens();
  });

  private readonly states = computed(() => this.data()?.states ?? []);
  private readonly realStates = computed(() => this.states().filter((s) => s.stateId != null));
  private readonly channelRows = computed(() => this.data()?.channels ?? []);

  protected readonly show = computed(() => {
    const d = this.data();
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    if (!d) return null;
    const timeline = d.timeline;
    return {
      performance: timeline.length > 0 && sum(timeline.map((p) => p.targeted + p.initiated + p.responded)) > 0,
      funnel: d.funnel.length > 0 && d.funnel[0].value > 0,
      statuses: d.campaignStatuses.length > 0,
      topCampaigns: d.topCampaigns.length > 0,
      responseTrend: sum(timeline.map((p) => p.responded)) > 0,
      heatmap: d.heatmap.some((c) => c.value > 0),
      campaignsByState: this.realStates().some((s) => s.campaigns > 0),
      targetedByState: this.states().some((s) => s.targeted > 0),
      responseByState: this.states().some((s) => s.targeted > 0),
      rateByState: this.realStates().some((s) => s.targeted > 0),
      map: this.realStates().some((s) => s.targeted > 0),
      channelShare: d.channels.some((c) => c.initiated > 0),
      channelDelivery: charts.SHOW_DELIVERED && d.channels.some((c) => c.initiated > 0),
      channelRate: d.channels.some((c) => c.targeted > 0),
      channelEngagement: d.channels.some((c) => c.targeted > 0),
      deliveryFunnel: charts.SHOW_DELIVERED && d.deliveryFunnels.length > 0,
      callOutcomes: d.callOutcomes.length > 0,
      skipped: (d.skipped ?? []).length > 0,
      agentCalling: !!d.agentCalling && d.agentCalling.totalCalls + d.agentCalling.pending > 0,
      agents: d.agents.length > 0,
    };
  });

  protected readonly tabs = computed(() => {
    const s = this.show();
    const list: { key: Tab; label: string; icon: string; visible: boolean }[] = [
      { key: 'overview', label: 'Overview', icon: 'bi-grid-1x2', visible: !!s && (s.performance || s.funnel || s.statuses || s.topCampaigns || s.responseTrend || s.heatmap) },
      { key: 'states', label: 'States', icon: 'bi-geo-alt', visible: !!s && (s.campaignsByState || s.targetedByState || s.rateByState) },
      { key: 'map', label: 'Map', icon: 'bi-map', visible: !!s && s.map },
      { key: 'channels', label: 'Channels', icon: 'bi-broadcast', visible: !!s && (s.channelShare || s.channelRate || s.deliveryFunnel || s.skipped) },
      { key: 'calls', label: 'IVR & agent calls', icon: 'bi-telephone', visible: !!s && (s.callOutcomes || s.agentCalling || s.agents) },
    ];
    return list.filter((t) => t.visible);
  });

  private ensureVisibleTab(): void {
    const tabs = this.tabs();
    if (tabs.length > 0 && !tabs.some((t) => t.key === this.tab())) this.tab.set(tabs[0].key);
    const funnels = this.data()?.deliveryFunnels ?? [];
    if (!funnels.some((f) => f.channel === this.funnelChannel())) this.funnelChannel.set(funnels[0]?.channel ?? null);
  }

  // Overview
  protected readonly performanceOpt = computed(() => charts.performanceOption(this.tokens(), this.data()?.timeline ?? [], this.grain()));
  protected readonly showDelivered = charts.SHOW_DELIVERED;
  protected readonly funnelOpt = computed(() =>
    charts.funnelOption(
      this.tokens(),
      (this.data()?.funnel ?? []).filter((s) => this.showDelivered || s.key !== 'reached'),
      this.showDelivered ? ['#3874ff', '#00b8d9', '#8b5cf6', '#25b003'] : ['#3874ff', '#00b8d9', '#25b003'],
    ),
  );
  protected readonly statusOpt = computed(() => charts.statusOption(this.tokens(), this.data()?.campaignStatuses ?? []));
  protected readonly topCampaignsOpt = computed(() => charts.topCampaignsOption(this.tokens(), this.data()?.topCampaigns ?? []));
  protected readonly responseTrendOpt = computed(() => charts.responseTrendOption(this.tokens(), this.data()?.timeline ?? []));
  protected readonly heatmapOpt = computed(() => charts.heatmapOption(this.tokens(), this.data()?.heatmap ?? []));

  // States
  protected readonly campaignsByStateRows = computed(() =>
    this.realStates().filter((s) => s.campaigns > 0).sort((a, b) => b.campaigns - a.campaigns),
  );
  protected readonly campaignsByStateOpt = computed(() =>
    charts.rankedBarOption(this.tokens(), this.campaignsByStateRows().map((s) => ({ name: s.stateName, value: s.campaigns })), {
      colour: '#3874ff',
      seriesName: 'Campaigns',
    }),
  );
  protected readonly targetedByStateRows = computed(() => this.states().filter((s) => s.targeted > 0).sort((a, b) => b.targeted - a.targeted));
  protected readonly targetedByStateOpt = computed(() =>
    charts.rankedBarOption(this.tokens(), this.targetedByStateRows().map((s) => ({ name: s.stateName, value: s.targeted })), {
      colour: '#00b8d9',
      seriesName: 'Candidates targeted',
    }),
  );
  protected readonly responseByStateOpt = computed(() => charts.stateResponseStackOption(this.tokens(), this.targetedByStateRows()));
  protected readonly rateByStateRows = computed(() => {
    const rows = this.realStates().filter((s) => s.targeted > 0).sort((a, b) => b.responseRate - a.responseRate || b.responded - a.responded);
    return this.allStates() ? rows : rows.slice(0, 10);
  });
  protected readonly rateByStateOpt = computed(() => {
    const rows = this.rateByStateRows();
    return charts.rankedBarOption(this.tokens(), rows.map((s) => ({ name: s.stateName, value: s.responseRate })), {
      colour: '#25b003',
      percent: true,
      seriesName: 'Response rate',
      detail: (i) => [
        { name: 'Responded', value: full(rows[i].responded) },
        { name: 'Targeted', value: full(rows[i].targeted) },
      ],
    });
  });
  protected readonly stateCount = computed(() => this.realStates().filter((s) => s.targeted > 0).length);

  // Map
  protected readonly mapOpt = computed(() => {
    const centres = this.mapCentres();
    this.mapView();
    return centres ? indiaMapOption(this.tokens(), this.states(), centres, this.mapRoam(), this.narrow()) : null;
  });
  /** People in campaigns aimed at several states (or none): there is no one state to place them in. */
  protected readonly notOnMap = computed(() => this.states().find((s) => s.stateId == null)?.targeted ?? 0);

  protected resetMapView(): void {
    this.mapView.update((n) => n + 1);
  }

  private loadMap(): void {
    loadIndiaMap().then(
      (centres) => this.mapCentres.set(centres),
      () => this.mapError.set('The map could not be loaded. Check your connection and open the tab again.'),
    );
  }

  protected retryMap(): void {
    this.mapError.set(null);
  }

  // Channels
  protected readonly channelShareOpt = computed(() => charts.channelShareOption(this.tokens(), this.channelRows()));
  protected readonly channelDeliveryOpt = computed(() => charts.channelDeliveryOption(this.tokens(), this.channelRows()));
  protected readonly channelRateOpt = computed(() => charts.channelRateOption(this.tokens(), this.channelRows()));
  protected readonly channelEngagementOpt = computed(() => charts.channelEngagementOption(this.tokens(), this.channelRows()));
  protected readonly deliveryFunnelOpt = computed(() => {
    const funnel = (this.data()?.deliveryFunnels ?? []).find((f) => f.channel === this.funnelChannel());
    const colour = CHANNEL_COLOURS[funnel?.channel ?? 'SMS'];
    return charts.funnelOption(this.tokens(), funnel?.stages ?? [], [colour, `${colour}dd`, `${colour}bb`, `${colour}99`, '#25b003']);
  });

  // Calls
  protected readonly callOutcomesOpt = computed(() => charts.callOutcomesOption(this.tokens(), this.data()?.callOutcomes ?? []));
  /** The list behind the skipped card. No dates: this page's dates choose campaigns, not the day someone was skipped. */
  protected readonly skippedLink = computed(() => {
    const f = this.effective();
    return { status: 'Skipped', stateId: f.stateIds.length === 1 ? f.stateIds[0] : null, campaignId: f.campaignId };
  });
  protected readonly skippedOpt = computed(() => charts.skippedOption(this.tokens(), this.data()?.skipped ?? []));
  protected readonly agentCallingOpt = computed(() => {
    const a = this.data()?.agentCalling;
    return a ? charts.agentCallingOption(this.tokens(), a) : {};
  });
  protected readonly agentsOpt = computed(() => charts.agentsOption(this.tokens(), this.data()?.agents ?? []));

  protected readonly barHeight = charts.barHeight;
}
