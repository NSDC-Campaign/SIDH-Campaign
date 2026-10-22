// Shape of public/privacy-notice.json: the notice text the Client approves and can edit without a code change.

export interface NoticeItem {
  item: string;
  why: string;
  /** The form field names this line covers. tools/check-privacy-notice.mjs checks these against the form templates. */
  fields: string[];
}

export interface NoticeFormText {
  summary: string;
  purpose: string;
  items: NoticeItem[];
}

export interface NoticeCommonText {
  summary: string;
  intro: string;
  whoWeAre: string;
  whoSees: string;
  whereStored: string;
  howLong: string;
  rightsHeading: string;
  rights: string[];
  howToExerciseHeading: string;
  howToExercise: string;
  withdrawHeading: string;
  withdraw: string;
  complaintHeading: string;
  complaint: string;
  consentHeading: string;
  consent: string;
  children: string;
}

export interface NoticeUiText {
  title: string;
  draftBanner: string;
  summaryHeading: string;
  readFull: string;
  formHeading: string;
  itemColumn: string;
  whyColumn: string;
  contactHeading: string;
  print: string;
  version: string;
  effective: string;
  back: string;
  unknownForm: string;
}

export interface PrivacyNotice {
  version: string;
  /** "DRAFT" shows a banner on every page that shows the notice. Anything else is treated as approved. */
  status: string;
  effectiveDate: string;
  organisation: { fiduciary: string; processor: string };
  contact: { officer: string; email: string; phone: string; address: string };
  providerName: string;
  languages: string[];
  languageNames: Record<string, string>;
  ui: Record<string, NoticeUiText>;
  common: Record<string, NoticeCommonText>;
  forms: Record<string, Record<string, NoticeFormText>>;
}
