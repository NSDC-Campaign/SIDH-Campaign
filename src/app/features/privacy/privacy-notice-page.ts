import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { PrivacyNoticeService } from '../../core/services/privacy-notice.service';

/**
 * The full privacy notice (/privacy). Public: no sign-in, because the people who need it are candidates reading
 * it from a form. ?form=<form name> adds the itemised list for that form; ?lang=<code> picks the language.
 * The text comes from /privacy-notice.json, which the Client edits.
 */
@Component({
  selector: 'app-privacy-notice-page',
  templateUrl: './privacy-notice-page.html',
})
export class PrivacyNoticePage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(PrivacyNoticeService);

  protected readonly loaded = signal(false);

  protected readonly formName = computed(() => this.params()?.get('form') ?? null);

  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  protected readonly notice = toSignal(
    this.route.queryParamMap.pipe(switchMap((p) => this.service.render(p.get('lang'), p.get('form')))),
    { initialValue: undefined },
  );

  protected setLanguage(code: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { lang: code }, queryParamsHandling: 'merge' });
  }

  protected print(): void {
    window.print();
  }
}
