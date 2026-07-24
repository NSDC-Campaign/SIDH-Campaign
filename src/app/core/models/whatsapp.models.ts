// Contracts mirroring the SIDH_Api WhatsApp endpoints (api/whatsapp/*).

export interface SendWhatsAppMessageRequest {
  campaignId: number;
  /** SIDH candidate reference — the number is resolved from SIDH server-side. */
  referenceId: string;
  templateName: string;
  languageCode?: string | null;
  parameters?: string[] | null;
  providerId?: number | null;
}

export interface WhatsAppMessage {
  whatsAppLogId: number;
  campaignId: number;
  campaignName: string | null;
  referenceId: string;
  messageId: string | null;
  templateName: string | null;
  deliveryStatus: string | null;
  sentDate: string | null;
  deliveredDate: string | null;
  readDate: string | null;
  errorMessage: string | null;
}

export interface WhatsAppStatus {
  whatsAppLogId: number;
  deliveryStatus: string | null;
  messageId: string | null;
  sentDate: string | null;
  deliveredDate: string | null;
  readDate: string | null;
  errorMessage: string | null;
}

export interface WhatsAppStatusCount {
  status: string;
  count: number;
}

export interface WhatsAppDeliveryReport {
  totalSent: number;
  delivered: number;
  read: number;
  pending: number;
  failed: number;
  deliveryRate: number;
  readRate: number;
  failureRate: number;
  byStatus: WhatsAppStatusCount[];
}

export interface WhatsAppTemplate {
  name: string;
  languageCode: string;
  category: string | null;
  body: string | null;
  parameterCount: number;
}

export interface RetryFailedWhatsAppResponse {
  attempted: number;
  succeeded: number;
  failed: number;
}

/** Query, filter, sort and paging options for GET /api/whatsapp/logs. */
export interface WhatsAppLogQuery {
  page: number;
  pageSize: number;
  search?: string | null;
  status?: string | null;
  templateName?: string | null;
  campaignId?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
  sortBy?: string | null;
  sortDescending?: boolean;
}

/** One language variant when creating a WhatsApp template. */
export interface WhatsAppTemplateLanguageInput {
  languageCode: string;
  /** Body text, using {{1}}, {{2}}, … for the dynamic parameters. */
  body: string;
  header?: string | null;
  footer?: string | null;
  /** Sample values for the body placeholders, in order. */
  example?: string[] | null;
}

/** A new WhatsApp template (one name, one or more language variants). */
export interface CreateWhatsAppTemplateRequest {
  name: string;
  category?: string | null;
  languages: WhatsAppTemplateLanguageInput[];
  providerId?: number | null;
}

/** Per-language outcome of a template submission. */
export interface WhatsAppTemplateLanguageResult {
  languageCode: string;
  success: boolean;
  templateId: string | null;
  status: string | null;
  errorMessage: string | null;
}

export interface WhatsAppTemplateCreateResponse {
  name: string;
  languages: WhatsAppTemplateLanguageResult[];
}
