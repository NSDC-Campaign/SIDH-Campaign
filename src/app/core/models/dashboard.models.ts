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
