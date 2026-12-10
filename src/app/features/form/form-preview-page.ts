import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { PublicFormService } from '../../core/services/public-form.service';
import { PrivacyNoticeService, RenderedNotice } from '../../core/services/privacy-notice.service';
import { applyLanguage, applyStaticAttributes, availableLanguages, wireVisibility } from './form-engine';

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
  as: 'অসমীয়া',
  ur: 'اردو',
};

/**
 * Admin-only rendered preview of a form template (/forms/preview/:file).
 * Mirrors the candidate page (form-render-page): downloads the same BODY-only
 * HTML from the API and runs the same data-* engine, so what admins see here is
 * exactly what candidates get — minus token validation and submission.
 */
@Component({
  selector: 'app-form-preview-page',
  imports: [],
  templateUrl: './form-preview-page.html',
  styleUrl: './form-render-page.scss',
})
export class FormPreviewPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PublicFormService);
  private readonly noticeService = inject(PrivacyNoticeService);
  private readonly sanitizer = inject(DomSanitizer);

  private readonly file = this.route.snapshot.paramMap.get('file') ?? '';
  /** Optional display name passed by the admin list; falls back to the file name. */
  protected readonly formName = this.route.snapshot.queryParamMap.get('name') || this.file;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly html = signal<SafeHtml | null>(null);

  /**
   * The short privacy notice, exactly as a candidate will see it above the questions. The preview exists so the
   * form can be approved as candidates see it, so it shows the notice too. The key is the form name; when the
   * admin list did not pass one, the template file name without ".html" (they match for the forms in use).
   */
  protected readonly notice = signal<RenderedNotice | null>(null);

  protected noticeLink(): string {
    return '/privacy?lang=' + encodeURIComponent(this.currentLang()) + '&form=' + encodeURIComponent(this.noticeKey());
  }

  private noticeKey(): string {
    return (this.formName || '').replace(/\.html$/i, '');
  }

  private loadNotice(): void {
    this.noticeService.render(this.currentLang(), this.noticeKey()).subscribe((n) => this.notice.set(n));
  }

  // Localisation
  protected readonly languages = signal<string[]>([]);
  protected readonly currentLang = signal<string>('en');
  protected readonly selectableLanguages = computed<string[]>(() => [
    'en',
    ...this.languages().filter((l) => l !== 'en'),
  ]);

  private readonly formHost = viewChild<ElementRef<HTMLElement>>('formHost');

  protected langName(code: string): string {
    return LANGUAGE_NAMES[code] ?? code;
  }

  protected changeLanguage(lang: string): void {
    this.currentLang.set(lang);
    this.loadNotice();
    const host = this.formHost()?.nativeElement ?? null;
    if (host) applyLanguage(host, lang);
  }

  constructor() {
    afterNextRender(() => this.load());
  }

  private load(): void {
    if (!this.file) {
      this.error.set('No template file was specified.');
      this.loading.set(false);
      return;
    }

    this.api.downloadTemplate(this.file).subscribe({
      next: (raw) => {
        this.html.set(this.sanitizer.bypassSecurityTrustHtml(raw));
        this.loading.set(false);
        this.wire();
      },
      error: () => {
        this.error.set('The form template could not be loaded.');
        this.loading.set(false);
      },
    });
  }

  private wire(attempt = 0): void {
    const host = this.formHost()?.nativeElement ?? null;
    if (!host) {
      if (attempt < 10) setTimeout(() => this.wire(attempt + 1), 30);
      return;
    }
    applyStaticAttributes(host);
    wireVisibility(host);

    const langs = availableLanguages(host);
    this.languages.set(langs);
    this.loadNotice();
    applyLanguage(host, 'en');
  }
}
