/** The Candidates page. Reference IDs and states only: no names, phone numbers or e-mail addresses. */
export type CandidateStatus = 'Skipped' | 'SmsSent' | 'Responded' | 'NotResponded' | 'NotContacted';

export interface CandidateQuery {
  /** Empty only when looking up a reference ID. */
  status: CandidateStatus | '';
  /** With the status Skipped only. */
  reason: string;
  stateId: number | null;
  campaignId: number | null;
  /** yyyy-MM-dd, Indian days, inclusive. */
  from: string;
  to: string;
  /** The start of a reference ID. */
  search: string;
}

/** One thing that happened to a person in one campaign. */
export interface CandidateEntry {
  status: CandidateStatus;
  statusLabel: string;
  campaignId: number;
  campaign: string;
  channel: string;
  reason: string | null;
  detail: string | null;
  when: string | null;
}

export interface CandidateRow {
  referenceId: string;
  state: string | null;
  /** Newest first. Empty for people not contacted yet. */
  entries: CandidateEntry[];
}

export interface CandidatePage {
  items: CandidateRow[];
  page: number;
  pageSize: number;
  hasNext: boolean;
}

export interface CandidateReasonCount {
  reason: string;
  label: string;
  count: number;
}

export interface CandidateCount {
  people: number;
  /** Rows a download would hold: one per person and campaign. */
  entries: number;
  /** Status Skipped only, whatever reason is chosen. */
  reasons: CandidateReasonCount[];
}

export interface CandidateCampaignOption {
  id: number;
  name: string;
  channel: string;
}
