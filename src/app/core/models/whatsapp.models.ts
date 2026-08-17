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

export type WhatsAppHeaderType = 'None' | 'Text' | 'Media' | 'Location';
export type WhatsAppHeaderMediaFormat = 'Image' | 'Video' | 'Document';

/** One language variant when creating a WhatsApp template. */
export interface WhatsAppTemplateLanguageInput {
  languageCode: string;
  /** Body text, using {{1}}, {{2}}, … for the dynamic parameters. */
  body: string;
  headerType?: WhatsAppHeaderType | null;
  /** Header text — required when headerType is "Text". */
  header?: string | null;
  /** Required when headerType is "Media". */
  headerMediaFormat?: WhatsAppHeaderMediaFormat | null;
  /** Required when headerType is "Media" (obtained via Meta's Resumable Upload API). */
  headerMediaHandle?: string | null;
  footer?: string | null;
  /** Sample values for the body placeholders, in order. */
  example?: string[] | null;
  /** Buttons, in submission order (same-type buttons must stay contiguous). */
  buttons?: WhatsAppTemplateButtonInput[] | null;
}

export type WhatsAppButtonType = 'QuickReply' | 'PhoneNumber' | 'Url';

/** One template button (max 25-char label; 10 QuickReply / 1 PhoneNumber / 2 Url per template). */
export interface WhatsAppTemplateButtonInput {
  type: WhatsAppButtonType;
  text: string;
  /** Required for PhoneNumber buttons. */
  phoneNumber?: string | null;
  /** Required for Url buttons. */
  url?: string | null;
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
