import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { PublicFormService } from '../../core/services/public-form.service';
import { PrivacyNoticeService, RenderedNotice } from '../../core/services/privacy-notice.service';
import { FormTokenInfo } from '../../core/models/form.models';
import { StepsSnapshot, applyLanguage, applyStaticAttributes, applyTextTokens, availableLanguages, prefill, serialize, validate, wireSteps, wireVisibility } from './form-engine';

/**
 * Translations for the app chrome around the form (buttons, headings) — these
 * live in the Angular template, not the server HTML, so the data-i18n engine
 * doesn't reach them. Keyed by language, then by string id; falls back to English.
 */
const UI_STRINGS: Record<string, Record<string, string>> = {
  en: { submit: 'Submit', submitting: 'Submitting…', step: 'Step', of: 'of', ended: 'This will be recorded as', optOutLink: 'Do not contact me again', optOutAsk: 'Do you want this programme to stop sending you messages and calling you?', optOutYes: 'Yes, stop contacting me', optOutCancel: 'Cancel', optOutDone: 'Done. This programme will not contact you again.', optOutFail: 'We could not record your request. Please try again.', consentLine: 'I have read how my answers will be used (privacy notice) and I agree.', consentLineAgent: 'I have told the candidate how their answers will be used, and they agree.', consentNeeded: 'Please tick the box to agree before you submit.' },
  hi: { submit: 'जमा करें', submitting: 'सबमिट हो रहा है…', step: 'चरण', of: '/', ended: 'इसे इस रूप में दर्ज किया जाएगा:', optOutLink: 'मुझसे दोबारा संपर्क न करें', optOutAsk: 'क्या आप चाहते हैं कि यह कार्यक्रम आपको संदेश भेजना और कॉल करना बंद कर दे?', optOutYes: 'हाँ, संपर्क करना बंद करें', optOutCancel: 'रद्द करें', optOutDone: 'ठीक है। यह कार्यक्रम आपसे दोबारा संपर्क नहीं करेगा।', optOutFail: 'आपका अनुरोध दर्ज नहीं हो सका। कृपया फिर से प्रयास करें।', consentLine: 'मैंने पढ़ लिया है कि मेरे उत्तरों का उपयोग कैसे होगा (गोपनीयता सूचना) और मैं सहमत हूँ।', consentLineAgent: 'मैंने उम्मीदवार को बता दिया है कि उनके उत्तरों का उपयोग कैसे होगा, और वे सहमत हैं।', consentNeeded: 'जमा करने से पहले सहमति के लिए बॉक्स चुनें।' },
  mr: { submit: 'सबमिट करा', submitting: 'सबमिट होत आहे…', step: 'टप्पा', of: '/', ended: 'हे असे नोंदवले जाईल:', optOutLink: 'माझ्याशी पुन्हा संपर्क करू नका', optOutAsk: 'हा कार्यक्रम तुम्हाला संदेश पाठवणे आणि कॉल करणे थांबवावे असे तुम्हाला वाटते का?', optOutYes: 'होय, संपर्क करणे थांबवा', optOutCancel: 'रद्द करा', optOutDone: 'ठीक आहे. हा कार्यक्रम तुमच्याशी पुन्हा संपर्क करणार नाही.', optOutFail: 'तुमची विनंती नोंदवता आली नाही. कृपया पुन्हा प्रयत्न करा.', consentLine: 'माझी उत्तरे कशी वापरली जातील हे मी वाचले आहे (गोपनीयता सूचना) आणि मी सहमत आहे.', consentLineAgent: 'उमेदवाराची उत्तरे कशी वापरली जातील हे मी त्यांना सांगितले आहे, आणि ते सहमत आहेत.', consentNeeded: 'सबमिट करण्यापूर्वी संमतीसाठी चौकटीवर खूण करा.' },
  pa: { submit: 'ਜਮ੍ਹਾਂ ਕਰੋ', submitting: 'ਜਮ੍ਹਾਂ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ…', step: 'ਪੜਾਅ', of: '/', ended: 'ਇਸਨੂੰ ਇਸ ਤਰ੍ਹਾਂ ਦਰਜ ਕੀਤਾ ਜਾਵੇਗਾ:', optOutLink: 'ਮੇਰੇ ਨਾਲ ਦੁਬਾਰਾ ਸੰਪਰਕ ਨਾ ਕਰੋ', optOutAsk: 'ਕੀ ਤੁਸੀਂ ਚਾਹੁੰਦੇ ਹੋ ਕਿ ਇਹ ਪ੍ਰੋਗਰਾਮ ਤੁਹਾਨੂੰ ਸੁਨੇਹੇ ਭੇਜਣਾ ਅਤੇ ਕਾਲ ਕਰਨਾ ਬੰਦ ਕਰ ਦੇਵੇ?', optOutYes: 'ਹਾਂ, ਸੰਪਰਕ ਕਰਨਾ ਬੰਦ ਕਰੋ', optOutCancel: 'ਰੱਦ ਕਰੋ', optOutDone: 'ਠੀਕ ਹੈ। ਇਹ ਪ੍ਰੋਗਰਾਮ ਤੁਹਾਡੇ ਨਾਲ ਦੁਬਾਰਾ ਸੰਪਰਕ ਨਹੀਂ ਕਰੇਗਾ।', optOutFail: 'ਤੁਹਾਡੀ ਬੇਨਤੀ ਦਰਜ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।', consentLine: 'ਮੈਂ ਪੜ੍ਹ ਲਿਆ ਹੈ ਕਿ ਮੇਰੇ ਜਵਾਬਾਂ ਦੀ ਵਰਤੋਂ ਕਿਵੇਂ ਹੋਵੇਗੀ (ਗੋਪਨੀਯਤਾ ਨੋਟਿਸ) ਅਤੇ ਮੈਂ ਸਹਿਮਤ ਹਾਂ।', consentLineAgent: 'ਮੈਂ ਉਮੀਦਵਾਰ ਨੂੰ ਦੱਸ ਦਿੱਤਾ ਹੈ ਕਿ ਉਨ੍ਹਾਂ ਦੇ ਜਵਾਬਾਂ ਦੀ ਵਰਤੋਂ ਕਿਵੇਂ ਹੋਵੇਗੀ, ਅਤੇ ਉਹ ਸਹਿਮਤ ਹਨ।', consentNeeded: 'ਜਮ੍ਹਾਂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਸਹਿਮਤੀ ਲਈ ਡੱਬੇ ਨੂੰ ਚੁਣੋ।' },
};

/** Human-readable labels for the disposition codes a form can end on. */
const DISPOSITION_LABELS: Record<string, string> = {
  WrongContact: 'Wrong Contact',
  TrainingNotConfirmed: 'Training Not Confirmed',
  Completed: 'Completed',
};

/**
 * Endings that close the interaction without a survey answer (the API's
 * ResponseDisposition.Terminal). Only these skip the consent line. A form can
 * also end early on "Completed" (an "Others" answer that stops the survey); the
 * candidate has still answered, so consent is needed, as the API requires.
 */
const TERMINAL_DISPOSITIONS = ['wrongcontact', 'trainingnotconfirmed'];

function isTerminal(code: string | null): boolean {
  return !!code && TERMINAL_DISPOSITIONS.includes(code.toLowerCase());
}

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
  private readonly noticeService = inject(PrivacyNoticeService);
  private readonly sanitizer = inject(DomSanitizer);

  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';

  // Agent-assisted filling (the dialer's agent screen): the agent link variant carries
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

  /**
   * "Do not contact me again". idle -> confirm (asks once, so a mis-tap does nothing) -> sending -> done.
   * Withdrawing is always possible from a valid link, including after the form has been submitted.
   */
  protected readonly optOutState = signal<'idle' | 'confirm' | 'sending' | 'done' | 'error'>('idle');

  /**
   * The short privacy notice shown above the questions, in the form's current language. Null until it loads, or if
   * the notice file is unavailable (the form never depends on it).
   */
  protected readonly notice = signal<RenderedNotice | null>(null);

  /**
   * Consent (CON-01/02). The page asks for one explicit agreement before Submit and sends it, with the notice version,
   * so the server can record when, how and under which notice the person agreed. A template that already has its own
   * required "Consent" checkbox is used as it is, so the person is never asked twice. An interaction that ends early
   * (a wrong number) needs no agreement. The line is built into the page, not read from the notice file, so a missing
   * notice file can never make submitting impossible.
   */
  protected readonly consentChecked = signal(false);
  protected readonly hasOwnConsent = signal(false);
  protected readonly needsConsentLine = computed(() => !this.hasOwnConsent() && !isTerminal(this.steps().disposition));

  /** Link to the full notice, for this form and language. */
  protected readonly noticeLink = computed(() => {
    const form = this.info()?.formName;
    const lang = this.currentLang();
    return '/privacy?lang=' + encodeURIComponent(lang) + (form ? '&form=' + encodeURIComponent(form) : '');
  });

  private loadNotice(): void {
    this.noticeService.render(this.currentLang(), this.info()?.formName).subscribe((n) => this.notice.set(n));
  }

  /**
   * Stepped-disclosure state for forms that declare data-step sections. Forms
   * without them report a single always-submittable step, so the chrome below
   * simply never appears for them.
   */
  protected readonly steps = signal<StepsSnapshot>({ current: 1, total: 1, disposition: null, canSubmit: true });

  /** True only for a multi-step instrument — drives the "Step N of M" indicator. */
  protected readonly stepped = computed(() => this.steps().total > 1);

  /** Label for the outcome a data-end answer will record, or null. */
  protected readonly dispositionLabel = computed(() => {
    const code = this.steps().disposition;
    return code ? DISPOSITION_LABELS[code] ?? code : null;
  });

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

  protected askOptOut(): void {
    this.optOutState.set('confirm');
  }

  protected cancelOptOut(): void {
    this.optOutState.set('idle');
  }

  protected confirmOptOut(): void {
    if (this.optOutState() === 'sending' || !this.token) return;
    this.optOutState.set('sending');
    this.api.optOut(this.token).subscribe({
      next: (res) => this.optOutState.set(res.success ? 'done' : 'error'),
      error: () => this.optOutState.set('error'),
    });
  }

  protected changeLanguage(lang: string): void {
    this.currentLang.set(lang);
    this.loadNotice();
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
        this.loadNotice();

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
    this.hasOwnConsent.set(!!host.querySelector('input[name="Consent"]'));
    // Pre-fill known candidate values before wiring visibility, so any data-show/hide
    // conditions evaluate against the pre-filled answers.
    prefill(host, this.info()?.prefill ?? null);
    wireVisibility(host);
    // After wireVisibility, so a step's completeness is judged against the
    // data-show reveals that are actually on screen.
    wireSteps(host, (state) => this.steps.set(state));

    // Localise: discover the form's languages and open it in the message's language.
    const langs = availableLanguages(host);
    this.languages.set(langs);
    const requested = (this.info()?.language ?? '').trim().toLowerCase();
    const initial = requested && langs.includes(requested) ? requested : 'en';
    this.currentLang.set(initial);
    this.loadNotice();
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

    const values = serialize(host);

    // Agreement: the template's own Consent box if it has one, otherwise the line this page adds. A wrong-contact
    // style ending needs none.
    const endsEarly = isTerminal(this.steps().disposition);
    const consentGiven = this.hasOwnConsent() ? !!values['Consent'] : this.consentChecked();
    if (!consentGiven && !endsEarly) {
      this.validationErrors.set([this.t('consentNeeded')]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    this.validationErrors.set([]);
    this.submitting.set(true);

    this.api.submit({
      token: this.token,
      consentGiven,
      noticeVersion: this.notice()?.version ?? null,
      values,
      source: this.source,
      agentId: this.agentId,
      callId: this.callId,
      // Whatever the language switcher was left on at submit time.
      language: this.currentLang(),
      // Set when a data-end answer closed the interaction early (clause 7).
      disposition: this.steps().disposition,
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
