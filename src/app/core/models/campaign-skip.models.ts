/** Candidates a campaign meant to contact (SMS, dialer) but did not, and why. Reference IDs and states only. */
export interface CampaignSkipReasonCount {
  reason: string;
  label: string;
  count: number;
}

export interface CampaignSkipSummary {
  total: number;
  reasons: CampaignSkipReasonCount[];
}

export interface CampaignSkipRow {
  referenceId: string;
  state: string | null;
  reason: string;
  reasonLabel: string;
  detail: string | null;
  channel: string;
  skippedAt: string;
}

export interface CampaignSkipQuery {
  page: number;
  pageSize: number;
  reason?: string;
  search?: string;
}
