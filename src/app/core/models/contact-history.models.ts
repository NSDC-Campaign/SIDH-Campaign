// Contracts for how often one person was contacted (api/contact-history).

export interface ChannelCount {
  /** SMS, WhatsApp or Voice. */
  channel: string;
  attempts: number;
  /** Delivered (SMS, WhatsApp) or answered (call). */
  reached: number;
  failed: number;
  /** Sent but not confirmed, missed, or pending. */
  other: number;
  firstContact: string | null;
  lastContact: string | null;
}

export interface CampaignContact {
  campaignId: number;
  campaignName: string;
  campaignChannel: string;
  sms: number;
  whatsApp: number;
  voice: number;
  included: boolean;
  formLinkSentDate: string | null;
  formSubmitted: boolean;
  lastContact: string | null;
}

export interface ContactEvent {
  date: string | null;
  channel: string;
  campaignId: number;
  campaignName: string;
  status: string | null;
  /** Reached, Failed or Other. */
  outcome: string;
}

export interface ActiveOptOut {
  channel: string;
  reason: string;
  createdDate: string;
}

export interface ContactHistory {
  referenceId: string;
  totalAttempts: number;
  channelsUsed: number;
  campaigns: number;
  firstContact: string | null;
  lastContact: string | null;
  channels: ChannelCount[];
  byCampaign: CampaignContact[];
  timeline: ContactEvent[];
  timelineTruncated: boolean;
  optOuts: ActiveOptOut[];
  /** Active wrong-number flags (Numbers to fix): left out of campaigns on these channels. */
  numberFlags?: { channel: string; reason: string; flaggedDate: string }[];
}
