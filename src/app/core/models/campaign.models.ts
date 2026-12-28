// Contracts mirroring the SIDH_Api campaign endpoints (api/campaigns/*).

export const CAMPAIGN_CHANNELS = ['SMS', 'WhatsApp', 'AgentAssisted', 'IVRS', 'Form'] as const;

/** Who a follow-up campaign targets within its series. */
export const CAMPAIGN_AUDIENCE_MODES = ['All', 'NonResponders', 'Responders'] as const;
export type CampaignAudienceMode = (typeof CAMPAIGN_AUDIENCE_MODES)[number];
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
  /** The campaign this one follows up; null for a standalone campaign. */
  sourceCampaignId: number | null;
  sourceCampaignName: string | null;
  /** All, NonResponders or Responders. */
  audienceMode: string | null;
  /** Why this campaign may contact people: Consent, LegitimateUse, LegalObligation or NotStated. */
  lawfulBasis?: string;
  /** Service (the programme's own messages) or Marketing (promotion; needs Consent). */
  messageClass?: string;
  /** One plain sentence on what the campaign is for. */
  purpose?: string | null;
  createdDate: string;
  recipientCount: number;
}

/** The choices for a campaign's lawful basis and message class (the API refuses anything else). */
export const LAWFUL_BASES: { value: string; label: string }[] = [
  { value: 'NotStated', label: 'Not stated yet' },
  { value: 'Consent', label: 'Consent of the person' },
  { value: 'LegitimateUse', label: 'Legitimate use (for example their own programme)' },
  { value: 'LegalObligation', label: 'Legal obligation' },
];

export const MESSAGE_CLASSES: { value: string; label: string }[] = [
  { value: 'Service', label: "Service — the programme's own messages" },
  { value: 'Marketing', label: 'Marketing — promotion (needs consent)' },
];

export interface CampaignDetail extends CampaignSummary {
  formName: string | null;
  smsTemplateId: number | null;
  smsTemplateName: string | null;
  stateIds: number[];
  /** SMS only: the template of each language it is sent in; empty when not chosen yet. */
  smsTemplates?: CampaignSmsTemplateChoice[];
  /** Target languages ("hi", "bn"); empty = any language. */
  languageCodes: string[];
  /** The dialer-side campaign (Smartflo dialer campaign ID) that receives this campaign's candidates. */
  dialerCampaignName: string | null;
  /** Head of the follow-up series this campaign belongs to. */
  rootCampaignId: number | null;
  /** Whether candidates new to SIDH since the series began are swept in. */
  includeNewCandidates: boolean;
  /** False once the campaign has pushed — the follow-up rule is then frozen. */
  canEditAudience: boolean;
  smsCount: number;
  whatsAppCount: number;
  ivrsCount: number;
  formResponseCount: number;
  deliveredCount: number;
  deliveryRate: number;
}

export interface CampaignSmsTemplateChoice {
  language: string;
  templateId: number;
}

export interface CreateCampaignRequest {
  campaignName: string;
  channel: string;
  formId?: number | null;
  smsTemplateId?: number | null;
  /** SMS only: one template for each language of the target languages, or of the chosen states. */
  smsTemplates?: CampaignSmsTemplateChoice[] | null;
  stateIds?: number[] | null;
  /** Target languages ("hi", "bn"): only candidates whose language (preferred, else their state's) is one of these. */
  languageCodes?: string[] | null;
  /** The dialer-side campaign (Smartflo dialer campaign ID). */
  dialerCampaignName?: string | null;
  /**
   * The campaign this one follows up. Any campaign of a series is equivalent —
   * the audience is resolved across the whole series.
   */
  sourceCampaignId?: number | null;
  /** Why this campaign may contact people. Omitted = unchanged (Not stated for a new campaign). */
  lawfulBasis?: string | null;
  /** Service (default) or Marketing. Marketing needs lawfulBasis = Consent. */
  messageClass?: string | null;
  /** One plain sentence on what the campaign is for. */
  purpose?: string | null;
  /** All, NonResponders or Responders. Defaults to NonResponders once a source is set. */
  audienceMode?: string | null;
  /** Sweep in candidates that joined SIDH after the series began. */
  includeNewCandidates?: boolean;
}

export interface ScheduleCampaignRequest {
  scheduledDate: string;
}

/**
 * The audience controls shared by every way of contacting a campaign's
 * candidates (dialer push, WhatsApp send, SMS). The server resolves one
 * audience from one set of rules whichever channel carries the message.
 */
export interface CampaignAudienceRequest {
  /** Optional manual narrowing; empty = all candidates the campaign targets. */
  referenceIds?: string[] | null;
  /**
   * Non-responders from an earlier campaign are excluded by default — listing one
   * here opts it back in.
   */
  includePendingReferenceIds?: string[] | null;
  /**
   * Candidates this campaign has already contacted are excluded by default —
   * listing one here sends it again deliberately.
   */
  includeAlreadyPushedReferenceIds?: string[] | null;
  /**
   * Candidates whose number is flagged as wrong (Numbers to fix) are excluded by
   * default — listing one here sends to them anyway.
   */
  includeWrongNumberReferenceIds?: string[] | null;
  /** "Select all" in the picker: the whole audience. A dialer push needs this or ticked referenceIds. */
  selectAll?: boolean;
  /** Include every earlier-campaign non-responder (the whole held-back group), without listing them. */
  includeAllPending?: boolean;
  /** Preview only: counts plus the first few names of each group, instead of every candidate. */
  summary?: boolean;
}

export interface ExecuteCampaignRequest extends CampaignAudienceRequest {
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
  /** Non-responders from an earlier campaign that were held back. */
  excludedPending?: number;
  /** Candidates this campaign had already contacted and were not sent again. */
  excludedAlreadySent?: number;
  /** Candidates dropped because they already submitted this campaign's form. */
  excludedResponded?: number;
  /** Candidates left out because they asked not to be contacted on this channel. */
  excludedOptedOut?: number;
  /** Left out because their number is flagged as wrong (Numbers to fix). */
  excludedWrongNumber?: number;
}

/** A background send (SMS) and its progress. Counts only. */
export interface CampaignRun {
  runId: number;
  campaignId: number;
  channel: string;
  /** Running, Paused, Halted (stopped by itself, can be resumed), Completed or Stopped. */
  status: string;
  total: number;
  sent: number;
  failed: number;
  /** Not tried: no valid number, no template in their language or English, or blocked at send time. */
  notSent: number;
  done: number;
  remaining: number;
  percent: number;
  excludedAlreadySent: number;
  excludedPending: number;
  excludedOptedOut: number;
  excludedWrongNumber: number;
  excludedResponded: number;
  stoppedReason?: string | null;
  /** Stopped only because Tata Tele has too many campaigns running: wait, then send the remaining. */
  gatewayBusy?: boolean;
  lastError?: string | null;
  createdDate: string;
  updatedDate: string;
  finishedDate?: string | null;
  isActive: boolean;
  canPause: boolean;
  canResume: boolean;
  canStop: boolean;
  /** True when the send goes out as files (Tata Tele bulk SMS). */
  byFile?: boolean;
  files?: CampaignSmsFile[];
  filesSubmitted?: number;
  /** About how many files the whole send needs. */
  filesExpected?: number;
}

/** One uploaded file of an SMS send; each is one campaign on the Tata Tele portal. */
export interface CampaignSmsFile {
  fileId: number;
  fileNumber: number;
  /** "Hindi": the language of this file. */
  language: string;
  /** Preparing, Uploading, Submitted, Unconfirmed (no clear answer: an operator must check) or Failed. */
  status: string;
  peopleCount: number;
  providerCampaignId: string | null;
  errorMessage: string | null;
  uploadStartedDate: string | null;
  submittedDate: string | null;
}

/** GET /api/campaigns/{id}/sms-check: what an SMS campaign will send, and what still stops it. */
export interface CampaignSmsCheck {
  problem: string | null;
  byFile: boolean;
  /** The message in each of the campaign's languages. */
  messages: CampaignSmsMessage[];
  peoplePerFile: number;
}

export interface CampaignSmsMessage {
  language: string;
  languageName: string;
  templateName: string;
  message: string;
}

/** POST /api/campaigns/{id}/sms-count: the files a send is made of, in the order they go out. */
export interface CampaignSmsCount {
  people: number;
  /** About how many files, each its own campaign on the Tata Tele portal. */
  files: number;
  /** People whose language is none of the campaign's; they get no SMS. */
  withoutLanguage: number;
  /** People without a valid mobile number; they get no SMS. */
  withoutNumber: number;
  /** States with fewer people than this share a file with others of the same language. */
  smallStatePeople: number;
  /** Small states together by language, then the big states from smallest to biggest. */
  plan: CampaignSmsPlanRow[];
}

/** One big state, or the small states of one language together. */
export interface CampaignSmsPlanRow {
  languageName: string;
  states: { state: string; people: number }[];
  people: number;
  files: number;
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
  /**
   * The candidate's personal form link, rebuilt from the code actually handed out
   * (dialer or message). Null when none was recorded — recipients pushed before this was
   * captured cannot have theirs recovered, because a new random nonce is drawn
   * every time a link is minted.
   */
  formUrl: string | null;
  /** Devices the candidate opened their link on, e.g. "Keypad phone" or "Android, Computer"; null if not opened. */
  openedOn: string | null;
  /** How many times the candidate opened their link. */
  openCount: number;
  /** Device the latest form was filled on, or "Agent"; null when no form was filled. */
  filledOn: string | null;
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
  /** People the message was submitted for (SMS has no delivery report). */
  submittedCount?: number;
  /** People who opened their form link. */
  formOpenedCount?: number;
  formSubmittedCount: number;
  formSubmissionRate: number;
  recipientsByStatus: CampaignBreakdownItem[];
  messagesByChannel: CampaignBreakdownItem[];
  /** Agents' dialer calls for this campaign (agent-assisted), from the dialer's webhooks. */
  dialerCallCount?: number;
  dialerAnsweredCount?: number;
  /** Dialer calls by the disposition the agent chose ("No disposition" when none was set). */
  dialerCallsByDisposition?: CampaignBreakdownItem[];
  /** Dialer calls by how they ended (Completed, NoAnswer, Busy, Failed). */
  dialerCallsByOutcome?: CampaignBreakdownItem[];
  /** Candidates this campaign's calls flagged as having a wrong number, still flagged. */
  wrongNumbersFlagged?: number;
  recentHistory: CampaignHistoryEntry[];
}

/** One candidate's generated form links (name is transient from SIDH, never stored). */
export interface GeneratedFormLink {
  referenceId: string;
  name: string | null;
  /** Bare link for the candidate — submissions record SubmittedBy=Candidate. */
  candidateUrl: string;
  /** Same link with agent markers — submissions record SubmittedBy=Agent. */
  agentUrl: string;
}

/** POST /api/campaigns/{id}/generate-links */
export interface GenerateFormLinksRequest {
  /** Selected SIDH reference ids; empty/null targets all candidates. */
  referenceIds?: string[] | null;
}

/** POST /api/campaigns/{id}/push-to-dialer */
/** A push carries exactly the shared audience controls. */
export type DialerPushRequest = CampaignAudienceRequest;

/** Outcome of a push to the dialer. */
export interface DialerPushResult {
  campaignId: number;
  dialerCampaignName: string;
  totalCandidates: number;
  queuedRows: number;
  failedRows: number;
  /** Candidates skipped because SIDH held no reachable number. */
  skippedNoPhone: number;
  /** Non-responders from an earlier campaign that were held back. */
  excludedPending: number;
  /** Candidates this campaign had already pushed and were not re-pushed. */
  excludedAlreadyPushed: number;
  /** Candidates dropped because they already submitted this campaign's form. */
  excludedResponded: number;
  /** Left out because the person asked not to be contacted on this channel. */
  excludedOptedOut?: number;
  /** Left out because their number is flagged as wrong (Numbers to fix). */
  excludedWrongNumber?: number;
  uploads: DialerUpload[];
  /** What happened on the dialer side, e.g. whether the lead list was attached to the dialer campaign. */
  providerNote?: string | null;
  /** With "Select all": candidates with a number still to push after this call. */
  remaining?: number;
  /** The most candidates one push call sends. */
  chunkSize?: number;
}

/** A dialer campaign created in the Smartflo portal (ID and name only). */
export interface DialerCampaignOption {
  id: string;
  name: string;
}

/** The dialer campaigns to pick from; `available` is false when Smartflo is not set up or did not answer (`reason` says why). */
export interface DialerCampaignList {
  available: boolean;
  reason: string | null;
  campaigns: DialerCampaignOption[];
}

/** One recorded bulk push, as shown in a campaign's upload history. */
export interface DialerUpload {
  uploadId: number;
  dialerCampaignName: string;
  transactionId: string | null;
  /** Completed or Failed ("Queued" only on old rows from the earlier dialer). */
  status: string;
  totalRows: number;
  numbersProcessed: number | null;
  numbersNotProcessed: number | null;
  /** Link to the dialer's failed-rows file, when it gives one. */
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
  /** When THIS campaign last pushed the candidate to the dialer. */
  pushedDate: string | null;
  /** Set when the candidate's number is flagged: WrongNumber or InvalidNumber. */
  wrongNumberReason?: string | null;
  wrongNumberFlaggedDate?: string | null;
}


/** POST /api/campaigns/{id}/audience-preview/pending — one page of the review's "didn't respond earlier" group. */
export interface HeldBackPageRequest {
  /** The picker's narrowing, as for the review (none = everyone). */
  referenceIds: string[];
  search: string;
  page: number;
  pageSize: number;
  /** Work the group out afresh (the review was just reloaded) instead of using the copy kept for a minute. */
  refresh: boolean;
}

export interface HeldBackPage {
  /** Rows matching the search. */
  total: number;
  /** The whole group, whatever the search. */
  groupTotal: number;
  page: number;
  pageSize: number;
  items: PushCandidatePreview[];
}
/** POST /api/campaigns/{id}/push-preview — what a push would send, before sending. */
export interface CampaignPushPreview {
  campaignId: number;
  dialerCampaignName: string | null;
  /** Candidates SIDH holds in the campaign's states, before any rule or narrowing. */
  totalInStates: number;
  /** The audience resolved from those — the universe a manual selection narrows within. */
  totalInAudience: number;
  /** Present when this campaign follows up an earlier one. */
  series: CampaignSeriesSummary | null;
  /** Pushed by default. */
  included: PushCandidatePreview[];
  /** Held back — non-responders from an earlier campaign; tick to include. */
  excludedPending: PushCandidatePreview[];
  /** Held back — this campaign already pushed them; tick to send again. */
  excludedAlreadyPushed: PushCandidatePreview[];
  /** Held back — an agent found their number to be wrong; tick to send anyway. */
  excludedWrongNumber?: PushCandidatePreview[];
  /** The size of each group (with a summary the lists above hold only the first few). */
  includedCount?: number;
  excludedPendingCount?: number;
  excludedAlreadyPushedCount?: number;
  excludedWrongNumberCount?: number;
  listsTruncated?: boolean;
  /** Dropped outright: already submitted this campaign's own form. Not re-includable. */
  excludedResponded: number;
  /** Dropped outright: the person asked not to be contacted on this channel. Not re-includable. */
  excludedOptedOut?: number;
}

/** One campaign's contribution to a follow-up series funnel. */
export interface CampaignSeriesStep {
  campaignId: number;
  campaignName: string;
  channel: string;
  contacted: number;
  responded: number;
  isCurrent: boolean;
}

/**
 * How a follow-up campaign's audience was arrived at. Contacted and responded
 * accumulate across the whole series, not just the campaign being followed up.
 */
export interface CampaignSeriesSummary {
  rootCampaignId: number;
  rootCampaignName: string | null;
  sourceCampaignId: number | null;
  sourceCampaignName: string | null;
  steps: CampaignSeriesStep[];
  audienceMode: string;
  includeNewCandidates: boolean;
  contacted: number;
  responded: number;
  stillOpen: number;
  newSinceSeriesStarted: number;
  noLongerInSidh: number;
}

/** GET /api/campaigns/{id}/candidate-count: candidates SIDH holds in the campaign's target states (a number only). */
export interface CampaignCandidateCount {
  campaignId: number;
  /** The campaign's target states; empty when it targets every state. */
  stateIds: number[];
  /** Candidates in those states, before the campaign's own rules (already contacted, opted out, wrong number). */
  inStates: number;
}

/** One candidate in a campaign's picker. The phone arrives masked from the server. */
export interface CampaignCandidateRow {
  referenceId: string;
  name: string | null;
  phone: string | null;
  state: string | null;
  hasPhone: boolean;
  /** Included, Pending, AlreadyPushed or WrongNumber (held back; see the review). */
  group: string;
}

/** GET /api/campaigns/{id}/candidates: one page of the campaign's audience. */
export interface CampaignCandidatePage {
  items: CampaignCandidateRow[];
  /** Candidates matching the search. */
  total: number;
  /** The whole audience, whatever the search: what "Select all" selects. */
  audienceTotal: number;
  page: number;
  pageSize: number;
}
