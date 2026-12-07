import { Component, afterNextRender, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SmsTemplateService } from '../../core/services/sms-template.service';
import { StatesService } from '../../core/services/states.service';
import { SmsTemplate, SmsTemplateLanguage } from '../../core/models/sms-template.models';

/**
 * Embeddable SMS template manager: create a template, author its multilingual
 * variants, and register it with MSG91 for a DLT flow id. Rendered inside the
 * SMS page's "Templates" tab (no page chrome of its own).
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
  // has no 'en' state), so both language selectors always have a valid option.
  protected readonly languageOptions = signal<string[]>(['en']);

  protected newTemplateName = '';
  protected langCode = '';
  protected langContent = '';
  /** Tata Tele template name of the language being edited. */
  protected langProviderName = '';

  // MSG91 registration inputs (for the selected template).
  protected regLanguage = 'en';
  protected regSenderId = '';
  protected regDltTemplateId = '';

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
    this.regSenderId = t.senderId ?? '';
    this.regDltTemplateId = t.dltTemplateId ?? '';
    this.regLanguage = t.languages[0]?.language ?? 'en';
  }

  /** Registers the selected template with MSG91 so it can send through its own DLT flow. */
  protected registerWithProvider(): void {
    const t = this.selected();
    if (!t) return;
    this.busy.set(true);
    this.api
      .register(t.templateId, {
        language: this.regLanguage.trim() || null,
        senderId: this.regSenderId.trim() || null,
        dltTemplateId: this.regDltTemplateId.trim() || null,
      })
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          if (r.success) {
            if (r.data) this.selected.set(r.data);
            this.flash('Template registered with MSG91.');
            this.load();
          } else {
            this.flash(r.message || 'Registration failed.', true);
          }
        },
        error: (e) => {
          this.busy.set(false);
          this.flash(e?.error?.message || 'Registration failed.', true);
        },
      });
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
    this.busy.set(true);
    this.api
      .upsertLanguage(t.templateId, {
        language: code,
        templateContent: this.langContent,
        isActive: existing?.isActive ?? true,
        providerTemplateName: this.langProviderName.trim(),
      })
      .subscribe({
      next: (r) => {
        this.busy.set(false);
        if (r.success) {
          if (r.data) this.selected.set(r.data);
          this.langCode = '';
          this.langContent = '';
          this.langProviderName = '';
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
  }

  /**
   * Picking a language code loads that language's stored Tata Tele template
   * name (or clears the field for a new language), so a save never wipes an
   * existing name or copies one language's name onto another.
   */
  protected onLangCodeChange(code: string): void {
    this.langCode = code;
    const t = this.selected();
    this.langProviderName = (t && this.findLanguage(t, code)?.providerTemplateName) ?? '';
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
