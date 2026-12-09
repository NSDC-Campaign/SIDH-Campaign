// States (api/states) and SMS templates (api/sms-templates).

export interface StateOption {
  stateId: number;
  stateName: string;
  languageCode: string | null;
  isActive: boolean;
}

/** A language a campaign can target, with the states whose language it is. */
export interface LanguageOption {
  code: string;
  name: string;
  states: string[];
}

export interface SmsTemplateLanguage {
  templateLanguageId: number;
  templateId: number;
  language: string;
  templateContent: string;
  isActive: boolean;
  /** Name of this language's DLT template in the Tata Tele SMS Template Manager (Tata sends templates by name). */
  providerTemplateName?: string | null;
}

export interface SmsTemplate {
  templateId: number;
  templateName: string;
  isActive: boolean;
  createdDate: string;
  /** MSG91 template (flow) id used when sending; null until registered. */
  msg91TemplateId: string | null;
  /** DLT-approved template id supplied at registration. */
  dltTemplateId: string | null;
  /** Registered DLT sender / header id. */
  senderId: string | null;
  /** MSG91 review status, e.g. "PENDING", "APPROVED". */
  msg91Status: string | null;
  /** True once the template has an MSG91 template id and can send dynamically. */
  isRegisteredWithProvider: boolean;
  languages: SmsTemplateLanguage[];
}

export interface UpsertTemplateLanguageRequest {
  language: string;
  templateContent: string;
  isActive: boolean;
  /** Left out keeps the stored name; an empty string clears it. */
  providerTemplateName?: string | null;
}

/** Registers a template with MSG91 (addTemplate) to obtain a sendable template id. */
export interface RegisterSmsTemplateRequest {
  /** Language variant whose content is submitted (defaults to "en"). */
  language?: string | null;
  /** Registered DLT sender / header id. */
  senderId?: string | null;
  /** DLT-approved template id from the operator's DLT portal. */
  dltTemplateId?: string | null;
  providerId?: number | null;
}
