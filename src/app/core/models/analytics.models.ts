// Contracts mirroring GET /api/analytics/dashboard. Counts only: no names, phone numbers or reference IDs.

/** Channel keys the analytics API uses (and accepts in its filter). */
export type AnalyticsChannel = 'WhatsApp' | 'SMS' | 'IVR' | 'AgentCalling' | 'FormLink';

export const ANALYTICS_CHANNELS: readonly { key: AnalyticsChannel; label: string }[] = [
  { key: 'WhatsApp', label: 'WhatsApp' },
  { key: 'SMS', label: 'SMS' },
  { key: 'IVR', label: 'IVR' },
  { key: 'AgentCalling', label: 'Agent Calling' },
];

export interface AnalyticsFilter {
  /** yyyy-MM-dd (Indian date) the campaigns were created from / to, inclusive; null for all time. */
  from: string | null;
  to: string | null;
  /** Empty = all states. */
  stateIds: number[];
  /** Empty = all channels. */
  channels: AnalyticsChannel[];
  campaignId: number | null;
}

export interface AnalyticsKpis {
  campaigns: number;
  /** Unique candidates. */
  targeted: number;
  /** Messages and calls. */
  initiated: number;
  delivered: number;
  /** Unique candidates who completed a form. */
  responded: number;
  nonResponded: number;
  /** responded / targeted, 0–100. */
  responseRate: number;
  failed: number;
}

export interface AnalyticsStateRow {
  /** Null for people whose state is not recorded. */
  stateId: number | null;
  stateName: string;
  campaigns: number;
  targeted: number;
  responded: number;
  nonResponded: number;
  responseRate: number;
  /** The same people split by their campaign's channel (the map's pie for this state). */
  channels: AnalyticsStateChannel[];
}

/** People of one state reached through one channel. */
export interface AnalyticsStateChannel {
  channel: AnalyticsChannel;
  label: string;
  targeted: number;
  responded: number;
  responseRate: number;
}

export interface AnalyticsChannelRow {
  channel: AnalyticsChannel;
  label: string;
  campaigns: number;
  initiated: number;
  delivered: number;
  failed: number;
  pending: number;
  targeted: number;
  responded: number;
  nonResponded: number;
  responseRate: number;
}

export interface AnalyticsStage {
  key: string;
  label: string;
  value: number;
}

export interface AnalyticsChannelFunnel {
  channel: AnalyticsChannel;
  label: string;
  stages: AnalyticsStage[];
}

export interface AnalyticsDailyPoint {
  date: string;
  targeted: number;
  initiated: number;
  delivered: number;
  responded: number;
}

export interface AnalyticsHeatCell {
  /** Monday = 0 … Sunday = 6. */
  day: number;
  hour: number;
  value: number;
}

export interface AnalyticsNamedCount {
  label: string;
  value: number;
}

export interface AnalyticsCampaignRow {
  campaignId: number;
  campaignName: string;
  channel: string;
  status: string;
  targeted: number;
  responded: number;
  responseRate: number;
}

export interface AnalyticsAgentCalling {
  totalCalls: number;
  connected: number;
  successful: number;
  pending: number;
}

export interface AnalyticsAgentRow {
  agentId: string;
  handled: number;
  successful: number;
}

export interface AnalyticsOption {
  id: number;
  name: string;
}

export interface AnalyticsCampaignOption {
  id: number;
  name: string;
  channel: string;
}

export interface AnalyticsDashboard {
  from: string | null;
  to: string | null;
  previousFrom: string | null;
  previousTo: string | null;
  kpis: AnalyticsKpis;
  previousKpis: AnalyticsKpis | null;
  states: AnalyticsStateRow[];
  channels: AnalyticsChannelRow[];
  funnel: AnalyticsStage[];
  deliveryFunnels: AnalyticsChannelFunnel[];
  timeline: AnalyticsDailyPoint[];
  heatmap: AnalyticsHeatCell[];
  campaignStatuses: AnalyticsNamedCount[];
  topCampaigns: AnalyticsCampaignRow[];
  callOutcomes: AnalyticsNamedCount[];
  /** Candidates the campaigns in view meant to contact (SMS, dialer) but did not, by reason. */
  skipped: AnalyticsNamedCount[];
  agentCalling: AnalyticsAgentCalling | null;
  agents: AnalyticsAgentRow[];
  stateOptions: AnalyticsOption[];
  campaignOptions: AnalyticsCampaignOption[];
}
