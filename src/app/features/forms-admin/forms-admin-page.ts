import { Component, afterNextRender, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { FormsAdminService } from '../../core/services/forms-admin.service';
import { FormMetadata } from '../../core/models/admin-form.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { FormResponsesPanel } from '../form-responses/form-responses-panel';

type Tab = 'definitions' | 'responses';

@Component({
  selector: 'app-forms-admin-page',
  imports: [FormsModule, DatePipe, PortalNav, FormResponsesPanel],
  templateUrl: './forms-admin-page.html',
  styleUrl: './forms-admin-page.scss',
})
export class FormsAdminPage {
  private readonly api = inject(FormsAdminService);
  private readonly origin = environment.apiBaseUrl.replace(/\/api\/?$/, '');

  protected readonly tab = signal<Tab>('definitions');

  protected readonly forms = signal<FormMetadata[]>([]);
  protected readonly loading = signal(true);
  protected readonly notice = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly busy = signal<number | null>(null);

  protected selectedFile: File | null = null;
  protected uploadName = '';
  protected uploadDescription = '';
  protected uploadVersion = '';

  constructor() {
    afterNextRender(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getForms().subscribe({
      next: (res) => {
        this.forms.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] ?? null;
    if (this.selectedFile && !this.uploadName) {
      this.uploadName = this.selectedFile.name.replace(/\.html$/i, '');
    }
  }

  protected upload(): void {
    if (!this.selectedFile || !this.uploadName.trim()) {
      this.flash('Choose an .html file and enter a form name.', true);
      return;
    }
    this.uploading.set(true);
    this.api.upload(this.selectedFile, this.uploadName.trim(), this.uploadDescription.trim(), this.uploadVersion.trim()).subscribe({
      next: (res) => {
        this.uploading.set(false);
        if (res.success) {
          this.flash('Form uploaded.');
          this.selectedFile = null;
          this.uploadName = '';
          this.uploadDescription = '';
          this.uploadVersion = '';
          this.load();
        } else {
          this.flash(res.message || 'Upload failed.', true);
        }
      },
      error: (err) => {
        this.uploading.set(false);
        this.flash(err?.error?.message || 'Upload failed.', true);
      },
    });
  }

  protected toggleActive(form: FormMetadata): void {
    this.busy.set(form.formId);
    this.api.update(form.formId, { formName: form.formName, description: form.description, isActive: !form.isActive }).subscribe({
      next: () => {
        this.busy.set(null);
        this.load();
      },
      error: (err) => {
        this.busy.set(null);
        this.flash(err?.error?.message || 'Update failed.', true);
      },
    });
  }

  protected remove(form: FormMetadata): void {
    this.busy.set(form.formId);
    this.api.delete(form.formId).subscribe({
      next: (res) => {
        this.busy.set(null);
        if (res.success) {
          this.flash('Form deleted.');
          this.load();
        } else {
          this.flash(res.message || 'Delete failed.', true);
        }
      },
      error: (err) => {
        this.busy.set(null);
        this.flash(err?.error?.message || 'Delete failed.', true);
      },
    });
  }

  protected previewUrl(htmlFile: string | null): string {
    return htmlFile ? `${this.origin}/forms/${htmlFile}` : '#';
  }

  private flash(text: string, isError = false): void {
    this.notice.set((isError ? '⚠ ' : '✓ ') + text);
    setTimeout(() => this.notice.set(null), 4000);
  }
}
