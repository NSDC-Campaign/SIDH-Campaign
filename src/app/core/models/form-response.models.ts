// Contracts for browsing stored form submissions (api/forms/{formId}/responses).

/** A field and its distinct submitted values — drives dynamic columns and filters. */
export interface FormFieldOptions {
  field: string;
  values: string[];
}

/** The filterable shape of a form's responses. */
export interface FormResponseSchema {
  formId: number;
  totalResponses: number;
  fields: FormFieldOptions[];
}

/** A single field=value filter (AND-combined server-side). */
export interface FormResponseFilter {
  field: string;
  value: string | null;
}

/** Query/filter/paging options for browsing responses. */
export interface FormResponseQueryRequest {
  campaignId?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
  filters?: FormResponseFilter[];
  search?: string | null;
  /** "Candidate" or "Agent" to filter by submission source; omitted = all. */
  submittedBy?: string | null;
  /** States.StateId (the unique state key) to filter by candidate state; omitted = all. */
  stateId?: number | null;
  /**
   * How the interaction ended: "Completed", a closing code such as
   * "TrainingNotConfirmed", or "All". Omitted = Completed only (the server default).
   */
  disposition?: string | null;
  page: number;
  pageSize: number;
}

/** One submission, pivoted to a field→value map. */
export interface FormResponseRow {
  responseId: number;
  campaignId: number;
  referenceId: string;
  submittedDate: string;
  /** "Candidate" or "Agent". */
  submittedBy: string;
  /** "Completed", or the closing code the form ended on (e.g. "TrainingNotConfirmed"). */
  disposition: string;
  /** Agent identifier when the submission was agent-assisted. */
  agentId: string | null;
  /** Device the form was filled on (Android, iPhone / iPad, Keypad phone, Computer, Unknown), or "Agent". */
  device: string;
  /** Language the form was filled in (e.g. "en", "hi"). */
  language: string | null;
  /** The candidate's state id (unique key) at submission time. */
  stateId: number | null;
  /** Display name for stateId — presentation only. */
  stateName: string | null;
  values: Record<string, string | null>;
}

/** A field value and how many matching submissions carried it. */
export interface FieldValueCount {
  value: string;
  count: number;
}

/** Distribution of one field's values across the matching submissions. */
export interface FieldBreakdown {
  field: string;
  values: FieldValueCount[];
}

/** Completion dashboard for a form (respects the active filters). */
export interface FormResponseStats {
  formId: number;
  sent: number;
  submitted: number;
  matching: number;
  completionRate: number;
  fields: FieldBreakdown[];
  /** Matching submissions the candidates filled themselves, by device. */
  submittedByDevice: FieldValueCount[];
  /** Candidates who opened this form's link, by device (campaign and date filters only). */
  openedByDevice: FieldValueCount[];
}

/** Generic paged envelope returned by the query endpoint. */
export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
}
