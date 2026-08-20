// Contracts mirroring the SIDH_Api campaign endpoints (api/campaigns/*).

export const CAMPAIGN_CHANNELS = ['SMS', 'WhatsApp', 'IVRS', 'Form'] as const;
export const CAMPAIGN_STATUSES = [
  'Draft',
  'Scheduled',
  'Running',
  'Stopped',
  'Completed',
  'Failed',
  'Cancelled',
] as const;

export interface CampaignSummary {
  campaignId: number;
  campaignName: string;
  channel: string;
  status: string;
  createdBy: number | null;
  createdByName: string | null;
  formId: number | null;
  createdDate: string;
  recipientCount: number;
}

export interface CampaignDetail extends CampaignSummary {
  formName: string | null;
  smsTemplateId: number | null;
  smsTemplateName: string | null;
  stateIds: number[];
  smsCount: number;
  whatsAppCount: number;
  ivrsCount: number;
  formResponseCount: number;
  deliveredCount: number;
  deliveryRate: number;
}

export interface CreateCampaignRequest {
  campaignName: string;
  channel: string;
  formId?: number | null;
  smsTemplateId?: number | null;
  stateIds?: number[] | null;
}

export interface ScheduleCampaignRequest {
  scheduledDate: string;
}

export interface ExecuteCampaignRequest {
  /** SIDH reference ids selected by the operator; empty/null targets all candidates. */
  referenceIds?: string[] | null;
  message?: string | null;
  templateName?: string | null;
  languageCode?: string | null;
  parameters?: string[] | null;
  providerId?: number | null;
}

export interface CampaignExecutionResult {
  campaignId: number;
  channel: string;
  totalCandidates: number;
  sent: number;
  failed: number;
}

export interface CampaignQuery {
  page: number;
  pageSize: number;
  search?: string | null;
  status?: string | null;
  channel?: string | null;
  createdBy?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
  sortBy?: string | null;
  sortDescending?: boolean;
}

export interface CampaignRecipient {
  campaignRecipientId: number;
  campaignId: number;
  referenceId: string;
  deliveryStatus: string | null;
  formSubmitted: boolean;
}

export interface CampaignRecipientQuery {
  page: number;
  pageSize: number;
  search?: string | null;
  deliveryStatus?: string | null;
  formSubmitted?: boolean | null;
  sortBy?: string | null;
  sortDescending?: boolean;
}

export interface CampaignHistoryEntry {
  auditId: number;
  userId: number | null;
  userName: string | null;
  action: string | null;
  createdDate: string;
}

export interface CampaignBreakdownItem {
  label: string;
  value: number;
}

export interface CampaignDashboard {
  campaignId: number;
  campaignName: string;
  channel: string;
  status: string;
  recipientCount: number;
  smsCount: number;
  whatsAppCount: number;
  ivrsCount: number;
  formResponseCount: number;
  deliveredCount: number;
  deliveryRate: number;
  formSubmittedCount: number;
  formSubmissionRate: number;
  recipientsByStatus: CampaignBreakdownItem[];
  messagesByChannel: CampaignBreakdownItem[];
  recentHistory: CampaignHistoryEntry[];
}

/** One candidate's generated form links (name is transient from SIDH, never stored). */
export interface GeneratedFormLink {
  referenceId: string;
  name: string | null;
  /** Bare link for the candidate — submissions record SubmittedBy=Candidate. */
  candidateUrl: string;
  /** Same link with agent markers — submissions record SubmittedBy=OzonetelAgent. */
  agentUrl: string;
}

/** POST /api/campaigns/{id}/generate-links */
export interface GenerateFormLinksRequest {
  /** Selected SIDH reference ids; empty/null targets all candidates. */
  referenceIds?: string[] | null;
}
