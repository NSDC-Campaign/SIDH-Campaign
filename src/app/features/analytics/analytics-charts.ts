import type { EChartsOption } from 'echarts';
import {
  AnalyticsAgentCalling,
  AnalyticsAgentRow,
  AnalyticsCampaignRow,
  AnalyticsChannelRow,
  AnalyticsDailyPoint,
  AnalyticsHeatCell,
  AnalyticsNamedCount,
  AnalyticsStage,
  AnalyticsStateRow,
} from '../../core/models/analytics.models';
import {
  ANALYTICS_PALETTE,
  CHANNEL_COLOURS,
  ChartTokens,
  OUTCOME_COLOURS,
  baseOption,
  categoryAxis,
  compact,
  dot,
  esc,
  full,
  valueAxis,
} from '../../shared/charts/echart/chart-theme';

/**
 * Option builders for the analytics page: data and theme tokens in, a complete ECharts option out. No state, no
 * Angular, so every chart can be rebuilt whenever the data or the theme changes.
 */

export type Grain = 'day' | 'week' | 'month';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Show every category label (ECharts otherwise skips some when a card is narrow). */
function everyLabel(t: ChartTokens) {
  return { axisLabel: { color: t.muted, fontWeight: 600, fontSize: 11, interval: 0 } };
}

/** A horizontal bar chart needs room for every label. */
export function barHeight(rows: number, min = 260): string {
  return `${Math.max(min, rows * 28 + 70)}px`;
}

function tooltipLines(title: string, lines: { colour: string; name: string; value: string }[]): string {
  return [`<div style="font-weight:800;margin-bottom:4px">${esc(title)}</div>`]
    .concat(lines.map((l) => `<div>${dot(l.colour)}${esc(l.name)} <b style="margin-left:8px">${esc(l.value)}</b></div>`))
    .join('');
}

// ------------------------------------------------------------------ over time

/** Every day from the first to the last, with zeros for days without activity, so lines do not jump gaps. */
export function fillDays(points: AnalyticsDailyPoint[]): AnalyticsDailyPoint[] {
  if (points.length < 2) return points;
  const byDate = new Map(points.map((p) => [p.date, p]));
  const result: AnalyticsDailyPoint[] = [];
  const day = new Date(`${points[0].date}T00:00:00`);
  const last = new Date(`${points[points.length - 1].date}T00:00:00`);
  while (day <= last) {
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    result.push(byDate.get(key) ?? { date: key, targeted: 0, initiated: 0, delivered: 0, responded: 0 });
    day.setDate(day.getDate() + 1);
  }
  return result;
}

/** Days rolled up into weeks (starting Monday) or months. */
export function rollUp(days: AnalyticsDailyPoint[], grain: Grain): AnalyticsDailyPoint[] {
  const points = fillDays(days);
  if (grain === 'day') return points;
  const groups = new Map<string, AnalyticsDailyPoint>();
  for (const p of points) {
    const d = new Date(`${p.date}T00:00:00`);
    let key: string;
    if (grain === 'month') {
      key = p.date.slice(0, 7);
    } else {
      const monday = new Date(d);
      monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    }
    const g = groups.get(key) ?? { date: key, targeted: 0, initiated: 0, delivered: 0, responded: 0 };
    g.targeted += p.targeted;
    g.initiated += p.initiated;
    g.delivered += p.delivered;
    g.responded += p.responded;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function dateLabel(key: string, grain: Grain): string {
  if (grain === 'month') {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  }
  const d = new Date(`${key}T00:00:00`);
  const text = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return grain === 'week' ? `Wk of ${text}` : text;
}

/**
 * Everything that needs delivery reports: the "Delivered / connected" box, its line in the performance chart and its
 * step in the conversion funnel, and the "Delivery success vs failure" and "Delivery funnel" cards. Off while no
 * delivery reports arrive (Tata Tele's delivery callback is not connected): delivered would only ever show zero and
 * every sent message would show as pending. Set true once they do.
 */
export const SHOW_DELIVERED: boolean = false;

export function performanceOption(t: ChartTokens, points: AnalyticsDailyPoint[], grain: Grain): EChartsOption {
  const rows = rollUp(points, grain);
  const labels = rows.map((r) => dateLabel(r.date, grain));
  const series = [
    { name: 'Candidates targeted', key: 'targeted' as const, colour: OUTCOME_COLOURS.cyan },
    { name: 'Messages / calls', key: 'initiated' as const, colour: OUTCOME_COLOURS.primary },
    ...(SHOW_DELIVERED ? [{ name: 'Delivered / connected', key: 'delivered' as const, colour: '#8b5cf6' }] : []),
    { name: 'Responded', key: 'responded' as const, colour: OUTCOME_COLOURS.good },
  ];
  return {
    ...baseOption(t),
    legend: { ...(baseOption(t).legend as object), top: 0, left: 0 },
    grid: { left: 8, right: 16, top: 40, bottom: rows.length > 20 ? 56 : 16, containLabel: true },
    tooltip: { ...(baseOption(t).tooltip as object), trigger: 'axis' },
    xAxis: categoryAxis(t, labels),
    yAxis: valueAxis(t),
    dataZoom: rows.length > 20 ? [{ type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false }, { type: 'slider', height: 18, bottom: 8, borderColor: t.border, textStyle: { color: t.muted } }] : [],
    series: series.map((s) =>
      s.key === 'targeted'
        ? {
            // People are added when a campaign is created, so they arrive in steps: bars, not a line.
            name: s.name,
            type: 'bar' as const,
            barMaxWidth: 14,
            itemStyle: { color: s.colour, opacity: 0.55, borderRadius: [3, 3, 0, 0] },
            data: rows.map((r) => r[s.key]),
          }
        : {
            name: s.name,
            type: 'line' as const,
            smooth: true,
            showSymbol: rows.length <= 31,
            symbolSize: 6,
            lineStyle: { width: 2.5, color: s.colour },
            itemStyle: { color: s.colour },
            areaStyle: s.key === 'responded' ? { color: s.colour, opacity: 0.12 } : undefined,
            data: rows.map((r) => r[s.key]),
          },
    ) as EChartsOption['series'],
  };
}

export function responseTrendOption(t: ChartTokens, days: AnalyticsDailyPoint[]): EChartsOption {
  const points = fillDays(days);
  return {
    ...baseOption(t),
    legend: { show: false },
    grid: { left: 8, right: 16, top: 16, bottom: points.length > 20 ? 52 : 12, containLabel: true },
    tooltip: {
      ...(baseOption(t).tooltip as object),
      trigger: 'axis',
      valueFormatter: (v) => `${full(v as number)} responded`,
    },
    xAxis: categoryAxis(t, points.map((p) => dateLabel(p.date, 'day')), { boundaryGap: false }),
    yAxis: valueAxis(t, { minInterval: 1 }),
    dataZoom: points.length > 20 ? [{ type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false }, { type: 'slider', height: 18, bottom: 6, borderColor: t.border, textStyle: { color: t.muted } }] : [],
    series: [
      {
        name: 'Responded',
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, color: OUTCOME_COLOURS.good },
        itemStyle: { color: OUTCOME_COLOURS.good },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: 'rgba(37,176,3,0.35)' }, { offset: 1, color: 'rgba(37,176,3,0.02)' }],
          },
        },
        data: points.map((p) => p.responded),
      },
    ],
  };
}

export function heatmapOption(t: ChartTokens, cells: AnalyticsHeatCell[]): EChartsOption {
  const max = Math.max(1, ...cells.map((c) => c.value));
  const hours = Array.from({ length: 24 }, (_, h) => `${h}`);
  return {
    ...baseOption(t),
    grid: { left: 8, right: 8, top: 8, bottom: 48, containLabel: true },
    tooltip: {
      ...(baseOption(t).tooltip as object),
      formatter: (p: any) => tooltipLines(`${DAYS[p.value[1]]}, ${p.value[0]}:00–${p.value[0]}:59`, [
        { colour: OUTCOME_COLOURS.primary, name: 'Messages / calls', value: full(p.value[2]) },
      ]),
    },
    xAxis: categoryAxis(t, hours, { splitArea: { show: false }, axisLabel: { color: t.muted, interval: 1 } }),
    yAxis: categoryAxis(t, DAYS, { inverse: true }),
    visualMap: {
      min: 0,
      max,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemHeight: 140,
      itemWidth: 10,
      textStyle: { color: t.muted },
      inRange: { color: t.dark ? ['#1b1f2c', '#3874ff', '#00b8d9'] : ['#eff2f6', '#85a9ff', '#3874ff'] },
    },
    series: [
      {
        type: 'heatmap',
        data: cells.map((c) => [c.hour, c.day, c.value]),
        itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 3 },
        emphasis: { itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,.3)' } },
      },
    ],
  };
}

// ------------------------------------------------------------------ funnels and donuts

export function funnelOption(t: ChartTokens, stages: AnalyticsStage[], colours: string[] = ANALYTICS_PALETTE): EChartsOption {
  const first = stages[0]?.value || 0;
  return {
    ...baseOption(t),
    legend: { show: false },
    tooltip: {
      ...(baseOption(t).tooltip as object),
      formatter: (p: any) => tooltipLines(p.name, [
        { colour: p.color, name: 'Count', value: full(p.value) },
        { colour: p.color, name: 'Of the first step', value: first ? `${((p.value * 100) / first).toFixed(1)}%` : '—' },
      ]),
    },
    series: [
      {
        type: 'funnel',
        left: '6%',
        right: '6%',
        top: 8,
        bottom: 8,
        minSize: '18%',
        sort: 'none',
        gap: 4,
        label: {
          show: true,
          position: 'inside',
          color: '#fff',
          fontWeight: 700,
          formatter: (p: any) => `${p.name}\n${compact(p.value)}${first ? ` · ${((p.value * 100) / first).toFixed(0)}%` : ''}`,
        },
        itemStyle: { borderWidth: 0 },
        data: stages.map((s, i) => ({ name: s.label, value: s.value, itemStyle: { color: colours[i % colours.length] } })),
      },
    ],
  };
}

export function donutOption(
  t: ChartTokens,
  slices: { name: string; value: number; colour?: string }[],
  centre: string,
): EChartsOption {
  const total = slices.reduce((s, x) => s + x.value, 0);
  return {
    ...baseOption(t),
    tooltip: {
      ...(baseOption(t).tooltip as object),
      formatter: (p: any) => tooltipLines(p.name, [
        { colour: p.color, name: full(p.value), value: `${p.percent}%` },
      ]),
    },
    legend: { ...(baseOption(t).legend as object), bottom: 0, left: 'center', type: 'plain' },
    graphic: [
      { type: 'text', left: 'center', top: '31%', style: { text: compact(total), fill: t.heading, fontSize: 22, fontWeight: 800, fontFamily: t.font } },
      { type: 'text', left: 'center', top: '42%', style: { text: centre, fill: t.muted, fontSize: 10, fontWeight: 700, fontFamily: t.font } },
    ],
    series: [
      {
        type: 'pie',
        radius: ['50%', '70%'],
        center: ['50%', '39%'],
        avoidLabelOverlap: true,
        padAngle: 2,
        itemStyle: { borderRadius: 6, borderColor: t.surface, borderWidth: 2 },
        label: { show: false },
        emphasis: { scale: true, scaleSize: 6 },
        data: slices.map((s) => ({ name: s.name, value: s.value, itemStyle: s.colour ? { color: s.colour } : undefined })),
      },
    ],
  };
}

const STATUS_COLOURS: Record<string, string> = {
  Running: '#3874ff',
  Completed: '#25b003',
  Scheduled: '#00b8d9',
  Draft: '#94a3b8',
  Stopped: '#f5b800',
  Failed: '#ec1f00',
  Cancelled: '#e5780b',
};

export function statusOption(t: ChartTokens, statuses: AnalyticsNamedCount[]): EChartsOption {
  return donutOption(t, statuses.map((s) => ({ name: s.label, value: s.value, colour: STATUS_COLOURS[s.label] })), 'CAMPAIGNS');
}

const CALL_COLOURS: Record<string, string> = {
  Answered: '#25b003',
  'Not answered': '#f5b800',
  Busy: '#e5780b',
  Failed: '#ec1f00',
  'In progress': '#00b8d9',
  'Callback requested': '#8b5cf6',
};

export function callOutcomesOption(t: ChartTokens, outcomes: AnalyticsNamedCount[]): EChartsOption {
  return donutOption(t, outcomes.map((o) => ({ name: o.label, value: o.value, colour: CALL_COLOURS[o.label] })), 'CALLS');
}

const SKIP_COLOURS: Record<string, string> = {
  'No valid mobile number': '#94a3b8',
  'Asked not to be contacted': '#8b5cf6',
  'Number flagged as wrong': '#e5780b',
  'Did not answer an earlier campaign': '#00b8d9',
  'Sending failed': '#ec1f00',
  'Not sent (other reason)': '#f5b800',
};

export function skippedOption(t: ChartTokens, reasons: AnalyticsNamedCount[]): EChartsOption {
  return donutOption(t, reasons.map((r) => ({ name: r.label, value: r.value, colour: SKIP_COLOURS[r.label] })), 'SKIPPED');
}

export function channelShareOption(t: ChartTokens, channels: AnalyticsChannelRow[]): EChartsOption {
  return donutOption(
    t,
    channels.filter((c) => c.initiated > 0).map((c) => ({ name: c.label, value: c.initiated, colour: CHANNEL_COLOURS[c.channel] })),
    'MESSAGES / CALLS',
  );
}

// ------------------------------------------------------------------ bars

interface HBarRow {
  name: string;
  value: number;
}

/** A ranked horizontal bar chart, biggest at the top. */
export function rankedBarOption(
  t: ChartTokens,
  rows: HBarRow[],
  opts: { colour: string; percent?: boolean; seriesName: string; detail?: (index: number) => { name: string; value: string }[] },
): EChartsOption {
  const ordered = [...rows];
  return {
    ...baseOption(t),
    legend: { show: false },
    grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      ...(baseOption(t).tooltip as object),
      trigger: 'item',
      formatter: (p: any) => tooltipLines(p.name, [
        { colour: opts.colour, name: opts.seriesName, value: opts.percent ? `${p.value}%` : full(p.value) },
        ...(opts.detail ? opts.detail(ordered.length - 1 - p.dataIndex).map((d) => ({ colour: t.muted, ...d })) : []),
      ]),
    },
    xAxis: valueAxis(t, opts.percent ? { max: 100, axisLabel: { color: t.muted, formatter: '{value}%' } } : {}),
    yAxis: categoryAxis(
      t,
      ordered.map((r) => r.name).reverse(),
      { axisLabel: { color: t.text, fontWeight: 600, width: 190, overflow: 'truncate' } },
    ),
    series: [
      {
        name: opts.seriesName,
        type: 'bar',
        barMaxWidth: 18,
        cursor: 'pointer',
        itemStyle: {
          borderRadius: [0, 6, 6, 0],
          color: {
            type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [{ offset: 0, color: `${opts.colour}99` }, { offset: 1, color: opts.colour }],
          },
        },
        label: {
          show: true,
          position: 'right',
          color: t.text,
          fontWeight: 700,
          formatter: (p: any) => (opts.percent ? `${p.value}%` : compact(p.value)),
        },
        data: ordered.map((r) => r.value).reverse(),
      },
    ],
  };
}

export function stateResponseStackOption(t: ChartTokens, rows: AnalyticsStateRow[]): EChartsOption {
  const ordered = [...rows].reverse();
  return {
    ...baseOption(t),
    legend: { ...(baseOption(t).legend as object), top: 0, left: 0 },
    grid: { left: 8, right: 24, top: 34, bottom: 8, containLabel: true },
    tooltip: { ...(baseOption(t).tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: valueAxis(t),
    yAxis: categoryAxis(t, ordered.map((r) => r.stateName), { axisLabel: { color: t.text, fontWeight: 600, width: 190, overflow: 'truncate' } }),
    series: [
      {
        name: 'Responded',
        type: 'bar',
        stack: 'people',
        barMaxWidth: 18,
        cursor: 'pointer',
        itemStyle: { color: OUTCOME_COLOURS.good },
        data: ordered.map((r) => r.responded),
      },
      {
        name: 'Not responded',
        type: 'bar',
        stack: 'people',
        barMaxWidth: 18,
        cursor: 'pointer',
        itemStyle: { color: t.dark ? '#475069' : '#cbd0dd', borderRadius: [0, 6, 6, 0] },
        data: ordered.map((r) => r.nonResponded),
      },
    ],
  };
}

export function channelDeliveryOption(t: ChartTokens, channels: AnalyticsChannelRow[]): EChartsOption {
  const rows = channels.filter((c) => c.initiated > 0);
  const stack = (name: string, key: 'delivered' | 'failed' | 'pending', colour: string, last = false) => ({
    name,
    type: 'bar' as const,
    stack: 'outcome',
    barMaxWidth: 46,
    cursor: 'pointer',
    itemStyle: { color: colour, borderRadius: last ? [6, 6, 0, 0] : 0 },
    data: rows.map((c) => c[key]),
  });
  return {
    ...baseOption(t),
    legend: { ...(baseOption(t).legend as object), top: 0, left: 0 },
    grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
    tooltip: { ...(baseOption(t).tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: categoryAxis(t, rows.map((c) => c.label), everyLabel(t)),
    yAxis: valueAxis(t),
    series: [
      // Short names keep the legend on one line; "delivered" covers answered calls, "pending" unanswered ones.
      stack('Delivered', 'delivered', OUTCOME_COLOURS.good),
      stack('Failed', 'failed', OUTCOME_COLOURS.bad),
      stack('Pending', 'pending', OUTCOME_COLOURS.waiting, true),
    ],
  };
}

export function channelRateOption(t: ChartTokens, channels: AnalyticsChannelRow[]): EChartsOption {
  const rows = channels.filter((c) => c.targeted > 0);
  return {
    ...baseOption(t),
    legend: { show: false },
    grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: {
      ...(baseOption(t).tooltip as object),
      formatter: (p: any) => {
        const c = rows[p.dataIndex];
        return tooltipLines(c.label, [
          { colour: CHANNEL_COLOURS[c.channel], name: 'Response rate', value: `${c.responseRate}%` },
          { colour: t.muted, name: 'Responded', value: full(c.responded) },
          { colour: t.muted, name: 'Targeted', value: full(c.targeted) },
        ]);
      },
    },
    xAxis: categoryAxis(t, rows.map((c) => c.label), everyLabel(t)),
    yAxis: valueAxis(t, { max: 100, axisLabel: { color: t.muted, formatter: '{value}%' } }),
    series: [
      {
        type: 'bar',
        barMaxWidth: 46,
        cursor: 'pointer',
        label: { show: true, position: 'top', color: t.text, fontWeight: 700, formatter: '{c}%' },
        data: rows.map((c) => ({ value: c.responseRate, itemStyle: { color: CHANNEL_COLOURS[c.channel], borderRadius: [6, 6, 0, 0] } })),
      },
    ],
  };
}

export function channelEngagementOption(t: ChartTokens, channels: AnalyticsChannelRow[]): EChartsOption {
  const rows = channels.filter((c) => c.targeted > 0);
  return {
    ...baseOption(t),
    legend: { ...(baseOption(t).legend as object), top: 0, left: 0 },
    grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
    tooltip: { ...(baseOption(t).tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: categoryAxis(t, rows.map((c) => c.label), everyLabel(t)),
    yAxis: valueAxis(t),
    series: [
      {
        name: 'Responded',
        type: 'bar',
        stack: 'people',
        barMaxWidth: 46,
        cursor: 'pointer',
        itemStyle: { color: OUTCOME_COLOURS.good },
        data: rows.map((c) => c.responded),
      },
      {
        name: 'Not responded',
        type: 'bar',
        stack: 'people',
        barMaxWidth: 46,
        cursor: 'pointer',
        itemStyle: { color: t.dark ? '#475069' : '#cbd0dd', borderRadius: [6, 6, 0, 0] },
        data: rows.map((c) => c.nonResponded),
      },
    ],
  };
}

export function topCampaignsOption(t: ChartTokens, rows: AnalyticsCampaignRow[]): EChartsOption {
  return rankedBarOption(
    t,
    rows.map((r) => ({ name: r.campaignName, value: r.responseRate })),
    {
      colour: OUTCOME_COLOURS.primary,
      percent: true,
      seriesName: 'Response rate',
      detail: (i) => [
        { name: 'Responded', value: full(rows[i].responded) },
        { name: 'Targeted', value: full(rows[i].targeted) },
        { name: 'Channel', value: rows[i].channel },
      ],
    },
  );
}

export function agentCallingOption(t: ChartTokens, a: AnalyticsAgentCalling): EChartsOption {
  const bars = [
    { name: 'Calls placed', value: a.totalCalls, colour: OUTCOME_COLOURS.primary },
    { name: 'Connected', value: a.connected, colour: OUTCOME_COLOURS.cyan },
    { name: 'Survey completed', value: a.successful, colour: OUTCOME_COLOURS.good },
    { name: 'Awaiting connection', value: a.pending, colour: OUTCOME_COLOURS.waiting },
  ];
  return {
    ...baseOption(t),
    legend: { show: false },
    grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: { ...(baseOption(t).tooltip as object), valueFormatter: (v) => full(v as number) },
    xAxis: categoryAxis(t, bars.map((b) => b.name), everyLabel(t)),
    yAxis: valueAxis(t),
    series: [
      {
        type: 'bar',
        barMaxWidth: 46,
        label: { show: true, position: 'top', color: t.text, fontWeight: 700, formatter: (p: any) => compact(p.value) },
        data: bars.map((b) => ({ value: b.value, itemStyle: { color: b.colour, borderRadius: [6, 6, 0, 0] } })),
      },
    ],
  };
}

export function agentsOption(t: ChartTokens, agents: AnalyticsAgentRow[]): EChartsOption {
  const ordered = [...agents].reverse();
  return {
    ...baseOption(t),
    legend: { ...(baseOption(t).legend as object), top: 0, left: 0 },
    grid: { left: 8, right: 36, top: 34, bottom: 8, containLabel: true },
    tooltip: { ...(baseOption(t).tooltip as object), trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: valueAxis(t, { minInterval: 1 }),
    yAxis: categoryAxis(t, ordered.map((a) => a.agentId), { axisLabel: { color: t.text, fontWeight: 600 } }),
    series: [
      {
        name: 'Interactions recorded',
        type: 'bar',
        barGap: '15%',
        barMaxWidth: 12,
        itemStyle: { color: OUTCOME_COLOURS.primary, borderRadius: [0, 4, 4, 0] },
        data: ordered.map((a) => a.handled),
      },
      {
        name: 'Survey completed',
        type: 'bar',
        barMaxWidth: 12,
        itemStyle: { color: OUTCOME_COLOURS.good, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: t.muted, fontWeight: 700, fontSize: 11 },
        data: ordered.map((a) => a.successful),
      },
    ],
  };
}
