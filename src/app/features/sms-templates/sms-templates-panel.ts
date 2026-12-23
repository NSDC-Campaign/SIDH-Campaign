import { Component, afterNextRender, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SmsTemplateService } from '../../core/services/sms-template.service';
import { StatesService } from '../../core/services/states.service';
import { SmsTemplate, SmsTemplateLanguage } from '../../core/models/sms-template.models';

/**
 * Embeddable SMS template manager: create a template, then enter each language's
 * approved text and DLT template ID. No page chrome of its own.
 */
@Component({
  selector: 'app-sms-templates-panel',
  imports: [FormsModule],
  templateUrl: './sms-templates-panel.html',
  styleUrl: './sms-templates-panel.scss',
})
export class SmsTemplatesPanel {
  private readonly api = inject(SmsTemplateService);
  private readonly states = inject(StatesService);

  protected readonly templates = signal<SmsTemplate[]>([]);
  protected readonly selected = signal<SmsTemplate | null>(null);
  protected readonly variables = signal<string[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly notice = signal<string | null>(null);

  // Distinct language codes sourced from the States table — 'en' is always
  // available as a fallback even before the states load (or if the table
  // has no 'en' state), so the language selector always has a valid option.
  protected readonly languageOptions = signal<string[]>(['en']);

  protected newTemplateName = '';
  protected langCode = '';
  protected langContent = '';
  /** Tata Tele template name of the language being edited. */
  protected langProviderName = '';
  /** DLT template ID of the language being edited; campaigns can be sent only in a language that has one. */
  protected langDltId = '';

  constructor() {
    afterNextRender(() => {
      this.load();
      this.api.getVariables().subscribe({ next: (r) => this.variables.set(r.data ?? []) });
      this.loadLanguageOptions();
    });
  }

  private loadLanguageOptions(): void {
    this.states.getStates().subscribe({
      next: (r) => {
        const codes = new Set<string>(['en']);
        for (const s of r.data ?? []) {
          if (s.languageCode) codes.add(s.languageCode.trim());
        }
        this.languageOptions.set([...codes].sort());
      },
      // Keep the 'en' fallback already set if the states list can't be loaded.
      error: () => {},
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getTemplates().subscribe({
      next: (r) => {
        this.templates.set(r.data ?? []);
        this.loading.set(false);
        const sel = this.selected();
        if (sel) {
          this.selected.set(this.templates().find((t) => t.templateId === sel.templateId) ?? null);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  protected select(t: SmsTemplate): void {
    this.selected.set(t);
    this.langCode = '';
    this.langContent = '';
    this.langProviderName = '';
    this.langDltId = '';
  }

  /** Languages a campaign can use: active, with a DLT template ID. */
  protected readyCount(t: SmsTemplate): number {
    return t.languages.filter((l) => l.isActive && !!l.dltTemplateId).length;
  }

  protected createMaster(): void {
    if (!this.newTemplateName.trim()) return;
    this.busy.set(true);
    this.api.create(this.newTemplateName.trim()).subscribe({
      next: (r) => {
        this.busy.set(false);
        if (r.success) {
          this.newTemplateName = '';
          this.flash('Template created.');
          if (r.data) this.selected.set(r.data);
          this.load();
        } else {
          this.flash(r.message || 'Create failed.', true);
        }
      },
      error: (e) => {
        this.busy.set(false);
        this.flash(e?.error?.message || 'Create failed.', true);
      },
    });
  }

  protected saveLanguage(): void {
    const t = this.selected();
    if (!t || !this.langCode.trim() || !this.langContent.trim()) return;
    const code = this.langCode.trim();
    // Keep an existing language's active flag; only brand-new languages start active.
    const existing = this.findLanguage(t, code);
    const dltTemplateId = this.langDltId.trim();
    if (dltTemplateId && !/^\d+$/.test(dltTemplateId)) {
      this.flash('The DLT template ID has digits only.', true);
      return;
    }
    this.busy.set(true);
    this.api
      .upsertLanguage(t.templateId, {
        language: code,
        templateContent: this.langContent,
        isActive: existing?.isActive ?? true,
        providerTemplateName: this.langProviderName.trim(),
        dltTemplateId,
      })
      .subscribe({
      next: (r) => {
        this.busy.set(false);
        if (r.success) {
          if (r.data) this.selected.set(r.data);
          this.langCode = '';
          this.langContent = '';
          this.langProviderName = '';
          this.langDltId = '';
          this.flash('Language saved.');
          this.load();
        } else {
          this.flash(r.message || 'Save failed.', true);
        }
      },
      error: (e) => {
        this.busy.set(false);
        this.flash(e?.error?.message || 'Save failed.', true);
      },
    });
  }

  protected editLanguage(l: SmsTemplateLanguage): void {
    this.langCode = l.language;
    this.langContent = l.templateContent;
    this.langProviderName = l.providerTemplateName ?? '';
    this.langDltId = l.dltTemplateId ?? '';
  }

  /**
   * Picking a language code loads that language's stored Tata Tele template
   * name and DLT ID (or clears them for a new language), so a save never wipes an
   * existing name or copies one language's name onto another.
   */
  protected onLangCodeChange(code: string): void {
    this.langCode = code;
    const t = this.selected();
    this.langProviderName = (t && this.findLanguage(t, code)?.providerTemplateName) ?? '';
    this.langDltId = (t && this.findLanguage(t, code)?.dltTemplateId) ?? '';
  }

  private findLanguage(t: SmsTemplate, code: string): SmsTemplateLanguage | undefined {
    const c = code.trim();
    return t.languages.find((l) => l.language === c);
  }

  protected removeLanguage(l: SmsTemplateLanguage): void {
    this.busy.set(true);
    this.api.deleteLanguage(l.templateLanguageId).subscribe({
      next: () => {
        this.busy.set(false);
        this.flash('Language removed.');
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.flash(e?.error?.message || 'Delete failed.', true);
      },
    });
  }

  protected toggleActive(t: SmsTemplate): void {
    this.busy.set(true);
    this.api.update(t.templateId, t.templateName, !t.isActive).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.flash(e?.error?.message || 'Update failed.', true);
      },
    });
  }

  protected removeMaster(t: SmsTemplate): void {
    this.busy.set(true);
    this.api.delete(t.templateId).subscribe({
      next: (r) => {
        this.busy.set(false);
        if (r.success) {
          if (this.selected()?.templateId === t.templateId) this.selected.set(null);
          this.flash('Template deleted.');
          this.load();
        } else {
          this.flash(r.message || 'Delete failed.', true);
        }
      },
      error: (e) => {
        this.busy.set(false);
        this.flash(e?.error?.message || 'Delete failed.', true);
      },
    });
  }

  protected insertVariable(v: string): void {
    this.langContent = (this.langContent || '') + `{{${v}}}`;
  }

  private flash(text: string, isError = false): void {
    this.notice.set((isError ? '⚠ ' : '✓ ') + text);
    setTimeout(() => this.notice.set(null), 4000);
  }
}
