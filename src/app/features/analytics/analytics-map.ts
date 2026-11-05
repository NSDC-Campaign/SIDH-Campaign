import type { EChartsOption } from 'echarts';
import { registerMap } from 'echarts/core';
import { AnalyticsStateRow } from '../../core/models/analytics.models';
import { CHANNEL_COLOURS, ChartTokens, OUTCOME_COLOURS, baseOption, dot, esc, full } from '../../shared/charts/echart/chart-theme';

/**
 * The India map on the analytics page: states shaded by response rate, and on each state a pie of the people its
 * campaigns targeted, split by channel. The state boundaries are a static file (public/maps), fetched only when the
 * map is first opened, so the rest of the page never pays for it.
 */

export const INDIA_MAP = 'india';

/** Where each state's pie and label sit: [longitude, latitude], from the map file's `cp`. */
export type StateCentres = Record<string, [number, number]>;

const MAP_URL = 'maps/india-states-lite.json';
const PIE_MIN = 7;
const PIE_MAX = 21;
/** Legend order, the same as the channel filter. */
const CHANNEL_ORDER = ['WhatsApp', 'SMS', 'IVR', 'AgentCalling', 'FormLink'];

let loading: Promise<StateCentres> | null = null;

/** Fetches and registers the map once; later calls get the same result. A failed fetch can be retried. */
export function loadIndiaMap(): Promise<StateCentres> {
  loading ??= fetch(MAP_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`Map file answered ${res.status}`);
      return res.json();
    })
    .then((geo: { features: { properties: { name: string; cp?: [number, number] } }[] }) => {
      registerMap(INDIA_MAP, geo as never);
      const centres: StateCentres = {};
      for (const f of geo.features) {
        if (f.properties.cp) centres[f.properties.name] = f.properties.cp;
      }
      return centres;
    })
    .catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}

/**
 * Pie radius in pixels: area grows with the number of people, so a state with 4× the people looks 4× the size.
 * On a phone the map is a third of the width, so the pies shrink with it.
 */
function pieRadius(people: number, most: number, narrow: boolean): number {
  const [min, max] = narrow ? [4, 11] : [PIE_MIN, PIE_MAX];
  return Math.round(min + (max - min) * Math.sqrt(people / Math.max(1, most)));
}

function line(colour: string, name: string, value: string): string {
  return `<div>${dot(colour)}${esc(name)} <b style="margin-left:8px">${esc(value)}</b></div>`;
}

/**
 * `narrow` is a phone-width layout: legend above and colour scale below the map instead of in its corners, smaller
 * pies, and state names only on hover, as there is no room for them beside the pies.
 */
export function indiaMapOption(
  t: ChartTokens,
  rows: AnalyticsStateRow[],
  centres: StateCentres,
  roam: boolean,
  narrow: boolean,
): EChartsOption {
  const placed = rows.filter((r) => r.stateId != null && r.targeted > 0 && centres[r.stateName]);
  const byName = new Map(placed.map((r) => [r.stateName, r]));
  const most = Math.max(1, ...placed.map((r) => r.targeted));
  // The shade spans the rates actually present (to the nearest 5%), so states at 25% and 33% look different.
  const rates = placed.map((r) => r.responseRate);
  const lowRate = Math.floor(Math.min(...rates, 100) / 5) * 5;
  const topRate = Math.max(lowRate + 5, Math.ceil(Math.max(...rates, 0) / 5) * 5);
  const channels = [...new Map(placed.flatMap((r) => r.channels ?? []).map((c) => [c.label, c.channel])).entries()]
    .sort((a, b) => CHANNEL_ORDER.indexOf(a[1]) - CHANNEL_ORDER.indexOf(b[1]));
  const base = baseOption(t);

  return {
    ...base,
    tooltip: {
      ...(base.tooltip as object),
      trigger: 'item',
      // Kept inside the chart, so a state near the edge does not push its tooltip off a phone screen.
      confine: true,
      formatter: (p: any) => {
        const state = byName.get(p.seriesType === 'pie' ? p.seriesName : p.name);
        if (!state) return `<b>${esc(p.name)}</b><div style="opacity:.75">No campaigns in view</div>`;
        const title = `<div style="font-weight:800;margin-bottom:4px">${esc(state.stateName)}</div>`;
        if (p.seriesType === 'pie') {
          const c = (state.channels ?? []).find((x) => x.label === p.name);
          if (!c) return title;
          return title
            + line(p.color, `${c.label} · people targeted`, full(c.targeted))
            + line(OUTCOME_COLOURS.good, 'Responded', `${full(c.responded)} (${c.responseRate}%)`)
            + `<div style="opacity:.75;margin-top:2px">${p.percent}% of this state's people</div>`;
        }
        return title
          + line(OUTCOME_COLOURS.cyan, 'People targeted', full(state.targeted))
          + line(OUTCOME_COLOURS.good, 'Responded', full(state.responded))
          + line(OUTCOME_COLOURS.primary, 'Response rate', `${state.responseRate}%`)
          + line(t.muted, 'Campaigns', full(state.campaigns));
      },
    },
    legend: {
      ...(base.legend as object),
      data: channels.map(([label]) => label),
      ...(narrow
        ? { orient: 'horizontal', top: 0, left: 'center', itemGap: 10 }
        : { orient: 'vertical', right: 8, top: 8, padding: [10, 12], backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 8 }),
    },
    visualMap: {
      type: 'continuous',
      seriesIndex: 0,
      min: lowRate,
      max: topRate,
      ...(narrow
        ? { orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 8, itemHeight: 120 }
        : { left: 8, bottom: 8, itemWidth: 10, itemHeight: 110 }),
      text: [`${topRate}% response`, `${lowRate}%`],
      textStyle: { color: t.muted, fontWeight: 600, fontSize: 11 },
      calculable: false,
      inRange: { color: t.dark ? ['#1b2742', '#3874ff'] : ['#e3ecff', '#3874ff'] },
    },
    geo: {
      map: INDIA_MAP,
      roam,
      scaleLimit: { min: 1, max: 10 },
      layoutCenter: ['50%', '50%'],
      layoutSize: narrow ? '88%' : '96%',
      selectedMode: false,
      itemStyle: { areaColor: t.borderSoft, borderColor: t.dark ? '#3a4258' : '#b9c2d3', borderWidth: 0.8 },
      emphasis: { itemStyle: { areaColor: t.dark ? '#2a3550' : '#cddbff' }, label: { show: false } },
      label: { show: false },
      // Names only where there is a pie, set just below it.
      regions: placed.map((r) => ({
        name: r.stateName,
        label: {
          show: !narrow,
          color: t.heading,
          fontWeight: 700,
          fontSize: 10,
          textBorderColor: t.surface,
          textBorderWidth: 3,
          offset: [0, pieRadius(r.targeted, most, narrow) + 8],
        },
      })),
    },
    series: [
      {
        // Shades each state by its response rate (through the visualMap above); draws nothing of its own.
        type: 'map',
        geoIndex: 0,
        data: placed.map((r) => ({ name: r.stateName, value: r.responseRate })),
      },
      ...placed.map((r) => ({
        type: 'pie' as const,
        name: r.stateName,
        coordinateSystem: 'geo',
        center: centres[r.stateName],
        radius: pieRadius(r.targeted, most, narrow),
        z: 10,
        // With every one of its channels switched off in the legend, a state's pie disappears instead of going grey.
        showEmptyCircle: false,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: { borderColor: t.surface, borderWidth: 1 },
        emphasis: { scale: true, scaleSize: 5, itemStyle: { shadowBlur: 12, shadowColor: 'rgba(0,0,0,.35)' } },
        data: (r.channels ?? [])
          .filter((c) => c.targeted > 0)
          .map((c) => ({ name: c.label, value: c.targeted, itemStyle: { color: CHANNEL_COLOURS[c.channel] ?? OUTCOME_COLOURS.neutral } })),
      })),
    ],
  } as EChartsOption;
}
