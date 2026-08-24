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
  /** Ozonetel-side outbound campaign that receives this campaign's bulk data. */
  ozonetelCampaignName: string | null;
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
  /** Name of the pre-created outbound campaign in the Ozonetel portal. */
  ozonetelCampaignName?: string | null;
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

/** POST /api/campaigns/{id}/push-to-ozonetel */
export interface OzonetelPushRequest {
  /** Optional manual narrowing; empty = all candidates in the campaign's states. */
  referenceIds?: string[] | null;
  /**
   * Non-responders from an earlier campaign are excluded by default — listing one
   * here opts it back into this push.
   */
  includePendingReferenceIds?: string[] | null;
}

/** Outcome of a push to Ozonetel. */
export interface OzonetelPushResult {
  campaignId: number;
  ozonetelCampaignName: string;
  totalCandidates: number;
  queuedRows: number;
  failedRows: number;
  /** Candidates skipped because SIDH held no reachable number. */
  skippedNoPhone: number;
  /** Non-responders from an earlier campaign that were held back. */
  excludedPending: number;
  uploads: OzonetelUpload[];
}

/** One recorded bulk push, as shown in a campaign's upload history. */
export interface OzonetelUpload {
  uploadId: number;
  ozonetelCampaignName: string;
  transactionId: string | null;
  /** Queued (awaiting Ozonetel's callback), Completed, or Failed. */
  status: string;
  totalRows: number;
  numbersProcessed: number | null;
  numbersNotProcessed: number | null;
  /** Ozonetel's failed-rows file (pre-signed, expires ~24h). */
  failedFilePath: string | null;
  errorMessage: string | null;
  createdDate: string;
  completedDate: string | null;
}

/** One candidate in a push preview (details come live from SIDH, not stored). */
export interface PushCandidatePreview {
  referenceId: string;
  name: string | null;
  state: string | null;
  /** False when SIDH holds no reachable number — the row cannot be pushed. */
  hasPhone: boolean;
  /** Set when this candidate never submitted an earlier campaign's form. */
  pendingCampaignId: number | null;
  pendingCampaignName: string | null;
  pendingSentDate: string | null;
}

/** POST /api/campaigns/{id}/push-preview — what a push would send, before sending. */
export interface CampaignPushPreview {
  campaignId: number;
  ozonetelCampaignName: string | null;
  totalInStates: number;
  /** Pushed by default. */
  included: PushCandidatePreview[];
  /** Held back — non-responders from an earlier campaign; tick to include. */
  excludedPending: PushCandidatePreview[];
}
