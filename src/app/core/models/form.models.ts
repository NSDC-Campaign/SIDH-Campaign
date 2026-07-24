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
  /** Known candidate values (from SIDH, phone excluded), keyed by form field name — used to pre-fill inputs. */
  prefill: Record<string, string> | null;
}

/** POST /api/forms/submit */
export interface SubmitFormRequest {
  token: string;
  values: Record<string, string>;
}
