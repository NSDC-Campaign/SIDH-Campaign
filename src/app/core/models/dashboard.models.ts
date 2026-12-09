// Contracts mirroring the SIDH_Api dashboard endpoints (api/dashboard/*).

/** Atomic chart unit: a category label with a magnitude. */
export interface ChartPoint {
  label: string;
  value: number;
}

/** GET /api/dashboard/summary */
export interface DashboardSummary {
  totalCampaigns: number;
  totalForms: number;
  totalUsers: number;
  totalRecipients: number;
  totalSmsSent: number;
  totalWhatsAppSent: number;
  totalIvrsCalls: number;
  totalFormResponses: number;
  overallDeliveryRate: number;
  campaignsByChannel: ChartPoint[];
  campaignsByStatus: ChartPoint[];
  messagesByChannel: ChartPoint[];
}

/** GET /api/dashboard/campaign-statistics */
export interface CampaignStatistics {
  totalCampaigns: number;
  byStatus: ChartPoint[];
  byChannel: ChartPoint[];
  campaignsOverTime: ChartPoint[];
}

/** GET /api/dashboard/sms-statistics */
export interface SmsStatistics {
  totalSent: number;
  delivered: number;
  pending: number;
  failed: number;
  deliveryRate: number;
  failureRate: number;
  byStatus: ChartPoint[];
  overTime: ChartPoint[];
}

/** GET /api/dashboard/whatsapp-statistics */
export interface WhatsAppStatistics {
  totalSent: number;
  delivered: number;
  read: number;
  pending: number;
  failed: number;
  deliveryRate: number;
  readRate: number;
  byStatus: ChartPoint[];
  overTime: ChartPoint[];
}

/** GET /api/dashboard/ivrs-statistics */
export interface IvrsStatistics {
  totalCalls: number;
  completed: number;
  failed: number;
  missed: number;
  connectRate: number;
  totalDurationSeconds: number;
  averageDurationSeconds: number;
  byStatus: ChartPoint[];
  overTime: ChartPoint[];
}

/** GET /api/dashboard/form-statistics */
export interface FormStatistics {
  totalForms: number;
  totalFields: number;
  totalResponses: number;
  totalFieldEntries: number;
  submissionRate: number;
  responsesOverTime: ChartPoint[];
  topFields: ChartPoint[];
}

/** GET /api/dashboard/recent-activities */
export interface RecentActivity {
  auditId: number;
  userId: number | null;
  userName: string | null;
  action: string | null;
  entityName: string | null;
  entityId: string | null;
  createdDate: string;
}

/** GET /api/dashboard/top-campaigns */
export interface TopCampaign {
  campaignId: number;
  campaignName: string;
  channel: string;
  status: string;
  createdDate: string;
  recipientCount: number;
  smsCount: number;
  whatsAppCount: number;
  ivrsCount: number;
  formResponseCount: number;
  deliveredCount: number;
  totalMessages: number;
  deliveryRate: number;
}

/** A chart point that also carries the state's id, so a click can drive the filter. */
export interface StateChartPoint {
  stateId: number;
  label: string;
  value: number;
}

/** A chart point that also carries the campaign's id, so a click can navigate to it. */
export interface CampaignChartPoint {
  campaignId: number;
  label: string;
  value: number;
}

/** One campaign's reach → submission conversion. */
export interface CampaignCompletionItem {
  campaignId: number;
  campaignName: string;
  sent: number;
  submitted: number;
  /** submitted / sent as 0–100. */
  rate: number;
}

/** One dialer push and how it fared. */
export interface UploadHealthItem {
  uploadId: number;
  campaignName: string;
  dialerCampaignName: string;
  status: string;
  totalRows: number;
  numbersProcessed: number | null;
  numbersNotProcessed: number | null;
  createdDate: string;
}

/** GET /api/dashboard/form-insights — chart-ready, optionally scoped to one state. */
export interface FormInsights {
  stateId: number | null;
  campaignId: number | null;
  submissionsOverTime: ChartPoint[];
  responsesByState: StateChartPoint[];
  responsesByLanguage: ChartPoint[];
  responsesBySource: ChartPoint[];
  /** Forms the candidates filled themselves, by device (Android, iPhone / iPad, Keypad phone, Computer, Unknown). */
  responsesByDevice: ChartPoint[];
  /** Candidates who opened their form link, by device; counts phones that could not fill the form too. */
  opensByDevice: ChartPoint[];
  /** Forms filled per campaign — always across all campaigns (state-scoped only). */
  responsesByCampaign: CampaignChartPoint[];
  campaignsByStatus: ChartPoint[];
  campaignCompletion: CampaignCompletionItem[];
  totalSent: number;
  totalSubmitted: number;
  completionRate: number;
  recentUploads: UploadHealthItem[];
}
