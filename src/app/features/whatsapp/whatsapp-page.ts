import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { PickerComponent } from '@ctrl/ngx-emoji-mart';
import { EmojiEvent } from '@ctrl/ngx-emoji-mart/ngx-emoji';
import { PagedResult } from '../../core/models/paged-result';
import { WhatsAppService } from '../../core/services/whatsapp.service';
import { StatesService } from '../../core/services/states.service';
import {
  WhatsAppButtonType,
  WhatsAppDeliveryReport,
  WhatsAppHeaderMediaFormat,
  WhatsAppHeaderType,
  WhatsAppLogQuery,
  WhatsAppMessage,
  WhatsAppStatus,
  WhatsAppTemplate,
  WhatsAppTemplateButtonInput,
  WhatsAppTemplateCreateResponse,
} from '../../core/models/whatsapp.models';
import { ChartPoint } from '../../core/models/dashboard.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { StatCard } from '../../shared/charts/stat-card/stat-card';

type Tab = 'send' | 'templates' | 'logs' | 'status' | 'report';

/** One editable language row in the create-template form. */
interface TemplateLangDraft {
  languageCode: string;
  body: string;
  headerType: WhatsAppHeaderType;
  header: string;
  headerMediaFormat: WhatsAppHeaderMediaFormat;
  headerMediaHandle: string;
  footer: string;
  /** Comma-separated sample values for the body placeholders. */
  example: string;
  buttons: WhatsAppTemplateButtonInput[];
}

const EMPTY_LANG_DRAFT = (): TemplateLangDraft => ({
  languageCode: '',
  body: '',
  headerType: 'None',
  header: '',
  headerMediaFormat: 'Image',
  headerMediaHandle: '',
  footer: '',
  example: '',
  buttons: [],
});

/**
 * Per-type button caps for template BUTTONS components, per Meta's docs:
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components#buttons
 */
const BUTTON_TYPE_LIMITS: Record<WhatsAppButtonType, number> = {
  QuickReply: 10,
  PhoneNumber: 1,
  Url: 2,
};

const BUTTON_TYPE_LABELS: Record<WhatsAppButtonType, string> = {
  QuickReply: 'Quick Reply',
  PhoneNumber: 'Call Phone Number',
  Url: 'Visit Website',
};

@Component({
  selector: 'app-whatsapp-page',
  imports: [ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, PortalNav, DonutChart, StatCard, PickerComponent],
  templateUrl: './whatsapp-page.html',
  styleUrl: './whatsapp-page.scss',
})
export class WhatsAppPage {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(WhatsAppService);
  private readonly states = inject(StatesService);

  protected readonly tab = signal<Tab>('send');

  // Distinct language codes sourced from the States table — 'en' is always
  // available as a fallback even before the states load (or if the table
  // has no 'en' state), so a new language row always has a valid selection.
  protected readonly languageOptions = signal<string[]>(['en']);

  // --- Templates ----------------------------------------------------------
  protected readonly templates = signal<WhatsAppTemplate[]>([]);
  protected readonly templatesLoading = signal(false);
  protected readonly params = signal<string[]>([]);

  // --- Send ---------------------------------------------------------------
  protected readonly sendForm = this.fb.nonNullable.group({
    campaignId: [null as number | null, [Validators.required, Validators.min(1)]],
    referenceId: ['', [Validators.required]],
    templateName: ['', [Validators.required]],
  });
  protected readonly sending = signal(false);
  protected readonly sendResult = signal<WhatsAppMessage | null>(null);
  protected readonly sendError = signal<string | null>(null);

  protected readonly selectedTemplate = computed<WhatsAppTemplate | null>(() => {
    const name = this.selectedName();
    return this.templates().find((t) => t.name === name) ?? null;
  });
  // Track the chosen template name reactively for the preview.
  private readonly selectedName = signal<string>('');

  protected readonly preview = computed<string>(() => {
    const tpl = this.selectedTemplate();
    if (!tpl?.body) return '';
    const values = this.params();
    return tpl.body.replace(/\{\{(\d+)\}\}/g, (_m, n) => {
      const val = values[Number(n) - 1];
      return val ? val : `{{${n}}}`;
    });
  });

  // --- Status lookup ------------------------------------------------------
  protected readonly lookupId = signal<number | null>(null);
  protected readonly statusResult = signal<WhatsAppStatus | null>(null);
  protected readonly statusLoading = signal(false);
  protected readonly statusError = signal<string | null>(null);

  // --- Report -------------------------------------------------------------
  protected readonly reportCampaignId = signal<number | null>(null);
  protected readonly report = signal<WhatsAppDeliveryReport | null>(null);
  protected readonly reportLoading = signal(false);
  protected readonly retryResult = signal<string | null>(null);
  protected readonly reportChart = computed<ChartPoint[]>(() =>
    (this.report()?.byStatus ?? []).map((s) => ({ label: s.status, value: s.count })),
  );

  // --- Create template (multi-language) -----------------------------------
  protected ctName = '';
  protected ctCategory = 'UTILITY';
  protected ctLanguages: TemplateLangDraft[] = [{ ...EMPTY_LANG_DRAFT(), languageCode: 'en' }];
  protected readonly creating = signal(false);
  protected readonly createResult = signal<WhatsAppTemplateCreateResponse | null>(null);
  protected readonly createError = signal<string | null>(null);

  // --- Logs ---------------------------------------------------------------
  protected logQuery: WhatsAppLogQuery = { page: 1, pageSize: 20, sortBy: 'sentDate', sortDescending: true };
  protected readonly logs = signal<PagedResult<WhatsAppMessage> | null>(null);
  protected readonly logsLoading = signal(false);
  protected readonly logsError = signal<string | null>(null);
  protected readonly rowBusy = signal<number | null>(null);

  constructor() {
    afterNextRender(() => {
      this.loadTemplates();
      this.loadReport();
      this.loadLanguageOptions();
    });
  }

  private loadLanguageOptions(): void {
    this.states.getStates().subscribe({
      next: (res) => {
        const codes = new Set<string>(['en']);
        for (const s of res.data ?? []) {
          if (s.languageCode) codes.add(s.languageCode.trim());
        }
        this.languageOptions.set([...codes].sort());
      },
      // Keep the 'en' fallback already set if the states list can't be loaded.
      error: () => {},
    });
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'logs' && this.logs() === null) {
      this.loadLogs();
    }
  }

  // --- Create template (multi-language) -----------------------------------
  protected addLanguage(): void {
    this.ctLanguages = [...this.ctLanguages, EMPTY_LANG_DRAFT()];
  }

  // --- Body formatting toolbar (per language row) --------------------------
  /** Which language row currently has its emoji picker open. */
  protected readonly emojiPickerOpenFor = signal<number | null>(null);

  protected toggleEmojiPicker(langIndex: number): void {
    this.emojiPickerOpenFor.set(this.emojiPickerOpenFor() === langIndex ? null : langIndex);
  }

  /** Wraps the selection (or inserts an empty pair at the cursor) with a markdown marker. */
  protected applyFormat(lang: TemplateLangDraft, textarea: HTMLTextAreaElement, marker: string): void {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const value = lang.body;

    lang.body = value.slice(0, start) + marker + value.slice(start, end) + marker + value.slice(end);

    const selStart = start + marker.length;
    const selEnd = end + marker.length;
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(selStart, selEnd);
    });
  }

  /** Strips WhatsApp's formatting markers (*, _, ~) from the selection, or the whole body if nothing is selected. */
  protected clearFormatting(lang: TemplateLangDraft, textarea: HTMLTextAreaElement): void {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const value = lang.body;

    if (start === end) {
      lang.body = value.replace(/[*_~]/g, '');
      return;
    }

    const stripped = value.slice(start, end).replace(/[*_~]/g, '');
    lang.body = value.slice(0, start) + stripped + value.slice(end);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start, start + stripped.length);
    });
  }

  /** Inserts the next unused {{n}} placeholder at the cursor. */
  protected insertVariable(lang: TemplateLangDraft, textarea: HTMLTextAreaElement): void {
    const token = `{{${this.nextVariableIndex(lang.body)}}}`;
    this.insertAtCursor(lang, textarea, token);
  }

  protected insertEmoji(lang: TemplateLangDraft, textarea: HTMLTextAreaElement, event: EmojiEvent): void {
    const native = event.emoji.native;
    if (native) {
      this.insertAtCursor(lang, textarea, native);
    }
    this.emojiPickerOpenFor.set(null);
  }

  private insertAtCursor(lang: TemplateLangDraft, textarea: HTMLTextAreaElement, text: string): void {
    const start = textarea.selectionStart ?? lang.body.length;
    const end = textarea.selectionEnd ?? lang.body.length;
    lang.body = lang.body.slice(0, start) + text + lang.body.slice(end);

    const pos = start + text.length;
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(pos, pos);
    });
  }

  private nextVariableIndex(body: string): number {
    const used = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    return used.length > 0 ? Math.max(...used) + 1 : 1;
  }

  // --- Buttons (per language row) ------------------------------------------
  protected readonly buttonTypeLabels = BUTTON_TYPE_LABELS;
  /** Which language row currently has its "+ Add Button" picker open. */
  protected readonly buttonPickerOpenFor = signal<number | null>(null);

  protected toggleButtonPicker(langIndex: number): void {
    this.buttonPickerOpenFor.set(this.buttonPickerOpenFor() === langIndex ? null : langIndex);
  }

  protected buttonCount(lang: TemplateLangDraft, type: WhatsAppButtonType): number {
    return lang.buttons.filter((b) => b.type === type).length;
  }

  protected buttonLimit(type: WhatsAppButtonType): number {
    return BUTTON_TYPE_LIMITS[type];
  }

  protected canAddButtonType(lang: TemplateLangDraft, type: WhatsAppButtonType): boolean {
    // Meta caps templates at 10 button components in total.
    return lang.buttons.length < 10 && this.buttonCount(lang, type) < BUTTON_TYPE_LIMITS[type];
  }

  protected addButton(lang: TemplateLangDraft, type: WhatsAppButtonType): void {
    if (!this.canAddButtonType(lang, type)) return;
    lang.buttons = [...lang.buttons, { type, text: '', phoneNumber: type === 'PhoneNumber' ? '' : null, url: type === 'Url' ? '' : null }];
    this.buttonPickerOpenFor.set(null);
  }

  protected removeButton(lang: TemplateLangDraft, index: number): void {
    lang.buttons = lang.buttons.filter((_, i) => i !== index);
  }

  protected removeLanguage(index: number): void {
    if (this.ctLanguages.length <= 1) return;
    this.ctLanguages = this.ctLanguages.filter((_, i) => i !== index);
  }

  protected submitCreate(): void {
    this.createError.set(null);
    this.createResult.set(null);

    const name = this.ctName.trim();
    if (!name || this.ctLanguages.some((l) => !l.languageCode.trim() || !l.body.trim())) {
      this.createError.set('Provide a template name and, for each language, a code and body.');
      return;
    }

    for (const lang of this.ctLanguages) {
      if (lang.headerType === 'Text' && !lang.header.trim()) {
        this.createError.set(`Language "${lang.languageCode}": a Text header needs header text.`);
        return;
      }
      if (lang.headerType === 'Media' && !lang.headerMediaHandle.trim()) {
        this.createError.set(
          `Language "${lang.languageCode}": a Media header needs a media handle (upload the sample asset via Meta's Resumable Upload API first).`,
        );
        return;
      }

      for (const button of lang.buttons) {
        if (!button.text.trim() || button.text.trim().length > 25) {
          this.createError.set(`Language "${lang.languageCode}": each button label must be 1–25 characters.`);
          return;
        }
        if (button.type === 'PhoneNumber' && !button.phoneNumber?.trim()) {
          this.createError.set(`Language "${lang.languageCode}": the Call Phone Number button needs a phone number.`);
          return;
        }
        if (button.type === 'Url' && !button.url?.trim()) {
          this.createError.set(`Language "${lang.languageCode}": the Visit Website button needs a URL.`);
          return;
        }
      }
    }

    this.creating.set(true);
    this.api
      .createTemplate({
        name,
        category: this.ctCategory,
        languages: this.ctLanguages.map((l) => ({
          languageCode: l.languageCode.trim(),
          body: l.body,
          headerType: l.headerType,
          header: l.headerType === 'Text' ? l.header.trim() : null,
          headerMediaFormat: l.headerType === 'Media' ? l.headerMediaFormat : null,
          headerMediaHandle: l.headerType === 'Media' ? l.headerMediaHandle.trim() : null,
          footer: l.footer.trim() || null,
          example: l.example
            .split(',')
            .map((v) => v.trim())
            .filter((v) => v.length > 0),
          buttons: l.buttons.map((b) => ({
            type: b.type,
            text: b.text.trim(),
            phoneNumber: b.type === 'PhoneNumber' ? b.phoneNumber?.trim() : null,
            url: b.type === 'Url' ? b.url?.trim() : null,
          })),
        })),
      })
      .subscribe({
        next: (res) => {
          this.creating.set(false);
          if (res.data) this.createResult.set(res.data);
          if (res.success) {
            this.ctName = '';
            this.ctLanguages = [{ ...EMPTY_LANG_DRAFT(), languageCode: 'en' }];
            this.loadTemplates();
          } else {
            this.createError.set(res.message || 'Template submission failed.');
          }
        },
        error: (err) => {
          this.creating.set(false);
          this.createError.set(err?.error?.message || 'Template submission failed.');
        },
      });
  }

  /** Total distinct {{n}} placeholders across a body — a quick param-count hint. */
  protected paramCount(body: string): number {
    const found = new Set((body.match(/\{\{\s*\d+\s*\}\}/g) ?? []).map((m) => m.replace(/\D/g, '')));
    return found.size;
  }

  // --- Logs ---------------------------------------------------------------
  protected loadLogs(): void {
    this.logsLoading.set(true);
    this.logsError.set(null);
    this.api.getLogs(this.logQuery).subscribe({
      next: (res) => {
        this.logs.set(res.data);
        this.logsLoading.set(false);
      },
      error: () => {
        this.logsError.set('Could not load WhatsApp logs.');
        this.logsLoading.set(false);
      },
    });
  }

  protected applyLogFilters(): void {
    this.logQuery.page = 1;
    this.loadLogs();
  }

  protected sortLogs(field: string): void {
    if (this.logQuery.sortBy === field) {
      this.logQuery.sortDescending = !this.logQuery.sortDescending;
    } else {
      this.logQuery.sortBy = field;
      this.logQuery.sortDescending = true;
    }
    this.loadLogs();
  }

  protected goToLogPage(page: number): void {
    const total = this.logs()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.logQuery.page = page;
    this.loadLogs();
  }

  protected refreshRowStatus(id: number): void {
    this.rowBusy.set(id);
    this.api.getStatus(id).subscribe({
      next: () => this.reloadRow(),
      error: () => this.rowBusy.set(null),
    });
  }

  protected retryRow(id: number): void {
    this.rowBusy.set(id);
    this.api.retry(id).subscribe({
      next: () => this.reloadRow(),
      error: () => this.rowBusy.set(null),
    });
  }

  private reloadRow(): void {
    this.api.getLogs(this.logQuery).subscribe({
      next: (res) => {
        this.logs.set(res.data);
        this.rowBusy.set(null);
      },
      error: () => this.rowBusy.set(null),
    });
  }

  protected loadTemplates(): void {
    this.templatesLoading.set(true);
    this.api.getTemplates().subscribe({
      next: (res) => {
        this.templates.set(res.data ?? []);
        this.templatesLoading.set(false);
      },
      error: () => this.templatesLoading.set(false),
    });
  }

  protected onTemplateChange(): void {
    const name = this.sendForm.controls.templateName.value;
    this.selectedName.set(name);
    const tpl = this.templates().find((t) => t.name === name);
    this.params.set(new Array(tpl?.parameterCount ?? 0).fill(''));
  }

  protected updateParam(index: number, value: string): void {
    this.params.update((arr) => {
      const next = [...arr];
      next[index] = value;
      return next;
    });
  }

  protected submitSend(): void {
    if (this.sendForm.invalid) {
      this.sendForm.markAllAsTouched();
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    this.sendResult.set(null);

    const raw = this.sendForm.getRawValue();
    const tpl = this.selectedTemplate();
    this.api
      .send({
        campaignId: Number(raw.campaignId),
        referenceId: raw.referenceId,
        templateName: raw.templateName,
        languageCode: tpl?.languageCode ?? 'en',
        parameters: this.params(),
      })
      .subscribe({
        next: (res) => {
          this.sending.set(false);
          if (res.success && res.data) {
            this.sendResult.set(res.data);
          } else {
            this.sendError.set(res.message || 'Failed to send message.');
          }
        },
        error: (err) => {
          this.sending.set(false);
          this.sendError.set(err?.error?.message || 'Failed to send WhatsApp message.');
        },
      });
  }

  // --- Status lookup ------------------------------------------------------
  protected lookup(): void {
    const id = this.lookupId();
    if (id == null) return;
    this.statusLoading.set(true);
    this.statusError.set(null);
    this.statusResult.set(null);
    this.api.getStatus(id).subscribe({
      next: (res) => {
        this.statusLoading.set(false);
        if (res.success && res.data) {
          this.statusResult.set(res.data);
        } else {
          this.statusError.set(res.message || 'Message not found.');
        }
      },
      error: (err) => {
        this.statusLoading.set(false);
        this.statusError.set(err?.error?.message || 'Message not found.');
      },
    });
  }

  protected retryLookup(): void {
    const current = this.statusResult();
    if (!current) return;
    this.statusLoading.set(true);
    this.api.retry(current.whatsAppLogId).subscribe({
      next: () => this.lookup(),
      error: () => this.statusLoading.set(false),
    });
  }

  // --- Report -------------------------------------------------------------
  protected loadReport(): void {
    this.reportLoading.set(true);
    this.api.getDeliveryReport(this.reportCampaignId()).subscribe({
      next: (res) => {
        this.report.set(res.data);
        this.reportLoading.set(false);
      },
      error: () => this.reportLoading.set(false),
    });
  }

  protected retryFailed(): void {
    this.retryResult.set(null);
    this.api.retryFailed(this.reportCampaignId()).subscribe({
      next: (res) => {
        if (res.data) {
          this.retryResult.set(`Retried ${res.data.attempted} — ${res.data.succeeded} succeeded, ${res.data.failed} failed.`);
        }
        this.loadReport();
      },
    });
  }

  // --- Shared helpers -----------------------------------------------------
  protected statusClass(status: string | null): string {
    const s = (status ?? '').toLowerCase();
    if (s === 'read') return 'text-bg-primary';
    if (s === 'delivered' || s === 'sent') return 'text-bg-success';
    if (['failed', 'error', 'undelivered', 'rejected'].includes(s)) return 'text-bg-danger';
    if (s === 'pending') return 'text-bg-secondary';
    return 'text-bg-info';
  }

  protected isFailed(status: string | null): boolean {
    return ['failed', 'error', 'undelivered', 'rejected'].includes((status ?? '').toLowerCase());
  }
}
