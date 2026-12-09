// Contracts for the candidate-facing dynamic form (api/forms/*).

/** GET /api/forms/token/{token} */
export interface FormTokenInfo {
  campaignId: number;
  campaignName: string;
  formId: number;
  formName: string;
  htmlFile: string;
  /** Language the message was sent in — the form opens in this language. Null = default (English). */
  language: string | null;
  /** True when this token's form was already submitted — show the thank-you view, not the form. */
  alreadySubmitted: boolean;
  /** True for the agent variant of the link (an agent fills the form during a call): the consent line is worded for the agent. */
  isAgentLink?: boolean;
  /** Known candidate values (from SIDH, phone excluded), keyed by form field name — used to pre-fill inputs. */
  prefill: Record<string, string> | null;
}

/** POST /api/forms/submit */
export interface SubmitFormRequest {
  token: string;
  /** The person agreed (their own checkbox, or on a call the agent confirming the candidate was told and agrees). */
  consentGiven?: boolean;
  /** The version of the privacy notice that was shown. */
  noticeVersion?: string | null;
  values: Record<string, string>;
  /** "agent" when the agent link variant (?src=agent) was used; omitted for candidates. */
  source?: string | null;
  /** The dialer's agent identifier, when the agent link carried one. */
  agentId?: string | null;
  /** The dialer's call id, when the agent link carried one. */
  callId?: string | null;
  /** Language the form was actually filled in — the switcher may change it mid-form. */
  language?: string | null;
  /**
   * How the interaction ended, from the answered option's data-end marker
   * ("WrongContact", "TrainingNotConfirmed"). Omitted when the survey was
   * answered in full — the server then records it as "Completed".
   */
  disposition?: string | null;
}
