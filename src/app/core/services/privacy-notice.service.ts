import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { NoticeCommonText, NoticeFormText, NoticeUiText, PrivacyNotice } from '../models/privacy-notice.models';

/** A notice rendered for one language (and optionally one form), with the organisation's details filled in. */
export interface RenderedNotice {
  language: string;
  isDraft: boolean;
  version: string;
  effectiveDate: string;
  ui: NoticeUiText;
  common: NoticeCommonText;
  form: NoticeFormText | null;
  languages: { code: string; name: string }[];
  contact: PrivacyNotice['contact'];
}

/**
 * Loads the privacy notice from /privacy-notice.json. The Client edits that one file to change the wording, the
 * contact details or the itemised list; nothing here needs to change. If the file cannot be loaded the form still
 * works and simply shows no notice panel (the form page never depends on it).
 */
@Injectable({ providedIn: 'root' })
export class PrivacyNoticeService {
  private readonly http = inject(HttpClient);

  private readonly notice$: Observable<PrivacyNotice | null> = this.http
    .get<PrivacyNotice>('privacy-notice.json', { headers: new HttpHeaders({ 'Cache-Control': 'no-cache' }) })
    .pipe(
      catchError(() => of(null)),
      shareReplay(1),
    );

  /** The notice for a language and, when given, a form name. Falls back to English where a language has no text. */
  render(language: string | null | undefined, formName: string | null | undefined): Observable<RenderedNotice | null> {
    return this.notice$.pipe(map((n) => (n ? this.build(n, language, formName) : null)));
  }

  private build(n: PrivacyNotice, language: string | null | undefined, formName: string | null | undefined): RenderedNotice {
    const lang = language && n.languages.includes(language) ? language : 'en';
    const values: Record<string, string> = {
      fiduciary: n.organisation.fiduciary,
      processor: n.organisation.processor,
      provider: n.providerName,
      officer: n.contact.officer,
      email: n.contact.email,
      phone: n.contact.phone,
      address: n.contact.address,
    };
    const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_m, key: string) => values[key] ?? `{${key}}`);

    const common = { ...(n.common[lang] ?? n.common['en']) };
    for (const key of ['intro', 'whoWeAre', 'whoSees', 'whereStored', 'howLong', 'howToExercise', 'withdraw', 'complaint', 'consent'] as const) {
      common[key] = fill(common[key]);
    }

    const form = formName ? (n.forms[formName]?.[lang] ?? n.forms[formName]?.['en'] ?? null) : null;

    return {
      language: lang,
      isDraft: n.status === 'DRAFT',
      version: n.version,
      effectiveDate: n.effectiveDate,
      ui: n.ui[lang] ?? n.ui['en'],
      common,
      form,
      languages: n.languages.map((code) => ({ code, name: n.languageNames[code] ?? code })),
      contact: n.contact,
    };
  }
}
