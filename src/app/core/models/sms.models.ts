// Contracts mirroring the SIDH_Api SMS endpoints (api/sms/*).

export interface SendSmsRequest {
  campaignId: number;
  /** SIDH candidate reference — the number is resolved from SIDH server-side. */
  referenceId: string;
  message: string;
  providerId?: number | null;
}

export interface SmsLog {
  smsLogId: number;
  campaignId: number;
  campaignName: string | null;
  referenceId: string;
  messageId: string | null;
  deliveryStatus: string | null;
  sentDate: string | null;
  deliveredDate: string | null;
  errorMessage: string | null;
}

export interface SmsStatus {
  smsLogId: number;
  deliveryStatus: string | null;
  messageId: string | null;
  sentDate: string | null;
  deliveredDate: string | null;
  errorMessage: string | null;
}

export interface SmsStatusCount {
  status: string;
  count: number;
}

export interface SmsDeliveryReport {
  totalSent: number;
  delivered: number;
  pending: number;
  failed: number;
  deliveryRate: number;
  failureRate: number;
  byStatus: SmsStatusCount[];
}

export interface SendBulkSmsRequest {
  campaignId: number;
  message: string;
  /** Target SIDH reference ids; empty/null = every candidate from SIDH. */
  referenceIds?: string[] | null;
  providerId?: number | null;
}

export interface SmsBulkResult {
  totalCandidates: number;
  sent: number;
  failed: number;
}

export interface SmsLogQuery {
  page: number;
  pageSize: number;
  search?: string | null;
  status?: string | null;
  campaignId?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
  sortBy?: string | null;
  sortDescending?: boolean;
}
