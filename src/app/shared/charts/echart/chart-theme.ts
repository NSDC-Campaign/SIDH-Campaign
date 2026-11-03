import type { EChartsOption } from 'echarts';

/**
 * Colours and helpers shared by every ECharts chart. ECharts draws on a canvas and cannot read CSS variables, so the
 * theme tokens are read from the page each time options are built (callers re-build them when the theme changes).
 */
export interface ChartTokens {
  font: string;
  text: string;
  heading: string;
  muted: string;
  border: string;
  borderSoft: string;
  surface: string;
  tooltipBg: string;
  dark: boolean;
}

/** Categorical palette: blue, cyan, green, orange, yellow, red, violet, pink. */
export const ANALYTICS_PALETTE = ['#3874ff', '#00b8d9', '#25b003', '#e5780b', '#f5b800', '#ec1f00', '#8b5cf6', '#ec4899'];

/** Each channel keeps one colour on every chart. */
export const CHANNEL_COLOURS: Record<string, string> = {
  WhatsApp: '#25b003',
  SMS: '#3874ff',
  IVR: '#8b5cf6',
  AgentCalling: '#e5780b',
  FormLink: '#64748b',
};

export const OUTCOME_COLOURS = {
  good: '#25b003',
  bad: '#ec1f00',
  waiting: '#f5b800',
  neutral: '#94a3b8',
  primary: '#3874ff',
  cyan: '#00b8d9',
};

export function readChartTokens(): ChartTokens {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    font: token('--phx-font', 'system-ui, sans-serif'),
    text: token('--phx-text', '#31374a'),
    heading: token('--phx-heading', '#141824'),
    muted: token('--phx-muted', '#6e7891'),
    border: token('--phx-border', '#e3e6ed'),
    borderSoft: token('--phx-border-soft', '#eff2f6'),
    surface: token('--phx-surface', '#ffffff'),
    tooltipBg: token('--phx-tooltip-bg', '#141824'),
    dark: document.documentElement.getAttribute('data-bs-theme') === 'dark',
  };
}

/** The look every chart shares: font, tooltip, legend, colours. Charts add their own series and axes. */
export function baseOption(t: ChartTokens): EChartsOption {
  return {
    color: ANALYTICS_PALETTE,
    backgroundColor: 'transparent',
    textStyle: { fontFamily: t.font, color: t.text },
    animationDuration: 600,
    tooltip: {
      backgroundColor: t.tooltipBg,
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: '#fff', fontFamily: t.font, fontSize: 12 },
      extraCssText: 'border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.25);',
    },
    legend: {
      textStyle: { color: t.muted, fontWeight: 600 },
      icon: 'circle',
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 14,
    },
  };
}

/** A category axis (labels) styled for the theme. */
export function categoryAxis(t: ChartTokens, data: string[], extra: Record<string, unknown> = {}) {
  return {
    type: 'category' as const,
    data,
    axisLine: { lineStyle: { color: t.border } },
    axisTick: { show: false },
    axisLabel: { color: t.muted, fontWeight: 600 },
    ...extra,
  };
}

/** A value axis styled for the theme, with compact Indian number labels. */
export function valueAxis(t: ChartTokens, extra: Record<string, unknown> = {}) {
  return {
    type: 'value' as const,
    splitLine: { lineStyle: { color: t.borderSoft } },
    axisLabel: { color: t.muted, formatter: (v: number) => compact(v) },
    ...extra,
  };
}

/** 1,25,000 — Indian grouping. */
export function full(value: number | null | undefined): string {
  return (value ?? 0).toLocaleString('en-IN');
}

/** 950 · 1.2K · 2.5L · 1.1Cr — Indian short form for big numbers. */
export function compact(value: number | null | undefined): string {
  const n = value ?? 0;
  const abs = Math.abs(n);
  const short = (x: number, unit: string) => `${(n / x).toFixed(abs / x >= 100 ? 0 : 1).replace(/\.0$/, '')}${unit}`;
  if (abs >= 1e7) return short(1e7, 'Cr');
  if (abs >= 1e5) return short(1e5, 'L');
  if (abs >= 1e3) return short(1e3, 'K');
  return n.toLocaleString('en-IN');
}

/** Escapes text that goes into tooltip HTML (campaign names and agent ids are typed by people). */
export function esc(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A coloured dot for a tooltip line. */
export function dot(colour: string): string {
  return `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${esc(colour)}"></span>`;
}
