import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { PublicFormService } from '../../core/services/public-form.service';
import { FormTokenInfo } from '../../core/models/form.models';
import { applyLanguage, applyStaticAttributes, applyTextTokens, availableLanguages, prefill, serialize, validate, wireVisibility } from './form-engine';

/**
 * Translations for the app chrome around the form (buttons, headings) — these
 * live in the Angular template, not the server HTML, so the data-i18n engine
 * doesn't reach them. Keyed by language, then by string id; falls back to English.
 */
const UI_STRINGS: Record<string, Record<string, string>> = {
  en: { submit: 'Submit', submitting: 'Submitting…' },
  hi: { submit: 'जमा करें', submitting: 'सबमिट हो रहा है…' },
  mr: { submit: 'सबमिट करा', submitting: 'सबमिट होत आहे…' },
  pa: { submit: 'ਜਮ੍ਹਾਂ ਕਰੋ', submitting: 'ਜਮ੍ਹਾਂ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ…' },
};

/** Display names for the language selector; falls back to the raw code. */
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'हिन्दी',
  mr: 'मराठी',
  pa: 'ਪੰਜਾਬੀ',
  bn: 'বাংলা',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  gu: 'ગુજરાતી',
  kn: 'ಕನ್ನಡ',
  ml: 'മലയാളം',
  or: 'ଓଡ଼ିଆ',
};

/**
 * The single generic candidate form page (/form/:token). Validates the token,
 * downloads the server-side HTML template, injects it into the app layout, and
 * runs the data-* engine for behaviour, validation and submission. It never
 * navigates away from the SPA and requires no per-form Angular code.
 */
@Component({
  selector: 'app-form-render-page',
  imports: [],
  templateUrl: './form-render-page.html',
  styleUrl: './form-render-page.scss',
})
export class FormRenderPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PublicFormService);
  private readonly sanitizer = inject(DomSanitizer);

  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';

  // Agent-assisted filling (Ozonetel screen-pop): the agent link variant carries
  // ?src=agent plus optional agentId/callId — passed through on submit so the
  // response records who filled the form. Absent for candidate links.
  private readonly source = this.route.snapshot.queryParamMap.get('src');
  private readonly agentId = this.route.snapshot.queryParamMap.get('agentId');
  private readonly callId = this.route.snapshot.queryParamMap.get('callId');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly info = signal<FormTokenInfo | null>(null);
  protected readonly html = signal<SafeHtml | null>(null);
  protected readonly validationErrors = signal<string[]>([]);

  // Localisation
  protected readonly languages = signal<string[]>([]);
  protected readonly currentLang = signal<string>('en');
  /** English plus any translated languages found in the form. */
  protected readonly selectableLanguages = computed<string[]>(() => [
    'en',
    ...this.languages().filter((l) => l !== 'en'),
  ]);

  private readonly formHost = viewChild<ElementRef<HTMLElement>>('formHost');

  protected langName(code: string): string {
    return LANGUAGE_NAMES[code] ?? code;
  }

  /** Translates an app-chrome string id for the current language (English fallback). */
  protected t(key: string): string {
    const lang = this.currentLang();
    return UI_STRINGS[lang]?.[key] ?? UI_STRINGS['en'][key] ?? key;
  }

  protected changeLanguage(lang: string): void {
    this.currentLang.set(lang);
    const host = this.formHost()?.nativeElement ?? null;
    if (!host) return;
    applyLanguage(host, lang);
    // applyLanguage restores the authored text, tokens and all — re-substitute.
    applyTextTokens(host, this.info()?.prefill ?? null);
  }

  constructor() {
    afterNextRender(() => this.load());
  }

  private load(): void {
    if (!this.token) {
      this.error.set('This form link is missing its token.');
      this.loading.set(false);
      return;
    }

    this.api.validateToken(this.token).subscribe({
      next: (res) => {
        if (!res.success || !res.data) {
          this.fail(res.message || 'This link is invalid or has expired.');
          return;
        }
        this.info.set(res.data);

        // Already submitted with this token → show the thank-you view, skip the form.
        if (res.data.alreadySubmitted) {
          this.submitted.set(true);
          this.loading.set(false);
          return;
        }

        this.downloadTemplate(res.data);
      },
      error: (err) => this.fail(err?.error?.message || 'This link is invalid or has expired.'),
    });
  }

  private downloadTemplate(info: FormTokenInfo): void {
    this.api.downloadTemplate(info.htmlFile).subscribe({
      next: (raw) => {
        this.html.set(this.sanitizer.bypassSecurityTrustHtml(raw));
        this.loading.set(false);
        this.wire();
      },
      error: () => this.fail('The form could not be loaded. Please try again later.'),
    });
  }

  private wire(attempt = 0): void {
    const host = this.formHost()?.nativeElement ?? null;
    if (!host) {
      if (attempt < 10) setTimeout(() => this.wire(attempt + 1), 30);
      return;
    }
    applyStaticAttributes(host);
    // Pre-fill known candidate values before wiring visibility, so any data-show/hide
    // conditions evaluate against the pre-filled answers.
    prefill(host, this.info()?.prefill ?? null);
    wireVisibility(host);

    // Localise: discover the form's languages and open it in the message's language.
    const langs = availableLanguages(host);
    this.languages.set(langs);
    const requested = (this.info()?.language ?? '').trim().toLowerCase();
    const initial = requested && langs.includes(requested) ? requested : 'en';
    this.currentLang.set(initial);
    applyLanguage(host, initial);
    // Last: applyLanguage has captured each element's authored default by now, so
    // substituting values into the text cannot be mistaken for the default.
    applyTextTokens(host, this.info()?.prefill ?? null);
  }

  protected submit(): void {
    const host = this.formHost()?.nativeElement ?? null;
    if (!host || !this.info()) return;

    const errors = validate(host);
    if (errors.length > 0) {
      this.validationErrors.set(errors.map((e) => e.message));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    this.validationErrors.set([]);
    this.submitting.set(true);
    const values = serialize(host);

    this.api.submit({
      token: this.token,
      values,
      source: this.source,
      agentId: this.agentId,
      callId: this.callId,
      // Whatever the language switcher was left on at submit time.
      language: this.currentLang(),
    }).subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.success) {
          this.submitted.set(true);
        } else {
          this.validationErrors.set([res.message || 'Submission failed. Please try again.']);
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.validationErrors.set([err?.error?.message || 'Submission failed. Please try again.']);
      },
    });
  }

  private fail(message: string): void {
    this.error.set(message);
    this.loading.set(false);
  }
}
