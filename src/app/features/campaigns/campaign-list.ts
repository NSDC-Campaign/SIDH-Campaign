import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { CampaignService } from '../../core/services/campaign.service';
import { FormsAdminService } from '../../core/services/forms-admin.service';
import { StatesService } from '../../core/services/states.service';
import { SmsTemplateService } from '../../core/services/sms-template.service';
import { FormMetadata } from '../../core/models/admin-form.models';
import { StateOption, SmsTemplate } from '../../core/models/sms-template.models';
import { PagedResult } from '../../core/models/paged-result';
import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_STATUSES,
  CampaignDetail,
  CampaignQuery,
  CampaignSummary,
} from '../../core/models/campaign.models';
import { ApiResponse } from '../../core/models/auth.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';

@Component({
  selector: 'app-campaign-list',
  imports: [ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, RouterLink, PortalNav],
  templateUrl: './campaign-list.html',
  styleUrl: './campaign-list.scss',
})
export class CampaignList {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CampaignService);
  private readonly formsApi = inject(FormsAdminService);
  private readonly statesApi = inject(StatesService);
  private readonly templatesApi = inject(SmsTemplateService);

  protected readonly channels = CAMPAIGN_CHANNELS;
  protected readonly statuses = CAMPAIGN_STATUSES;
  protected readonly forms = signal<FormMetadata[]>([]);
  protected readonly states = signal<StateOption[]>([]);
  protected readonly templates = signal<SmsTemplate[]>([]);

  protected readonly query: CampaignQuery = {
    page: 1,
    pageSize: 10,
    search: '',
    status: '',
    channel: '',
    sortBy: 'createdDate',
    sortDescending: true,
  };
  protected readonly result = signal<PagedResult<CampaignSummary> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rowBusy = signal<number | null>(null);

  // Create / edit panel
  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    campaignName: ['', [Validators.required, Validators.maxLength(200)]],
    channel: ['SMS', [Validators.required]],
    formId: [null as number | null],
    smsTemplateId: [null as number | null],
    stateIds: [[] as number[]],
  });

  /** The chosen channel, tracked reactively so the form shows channel-specific fields. */
  protected readonly channel = toSignal(this.form.controls.channel.valueChanges, {
    initialValue: this.form.controls.channel.value,
  });

  // --- Target-states searchable multi-select ------------------------------
  protected readonly stateSearch = signal('');

  /** Selected state ids, mirrored from the form control so the UI reacts to changes. */
  protected readonly selectedStateIds = toSignal(this.form.controls.stateIds.valueChanges, {
    initialValue: this.form.controls.stateIds.value,
  });

  /** States matching the current search term. */
  protected readonly filteredStates = computed(() => {
    const term = this.stateSearch().trim().toLowerCase();
    const all = this.states();
    if (!term) return all;
    return all.filter(
      (s) =>
        s.stateName.toLowerCase().includes(term) || (s.languageCode ?? '').toLowerCase().includes(term),
    );
  });

  protected isStateSelected(id: number): boolean {
    return (this.selectedStateIds() ?? []).includes(id);
  }

  protected toggleState(id: number): void {
    const current = this.form.controls.stateIds.value ?? [];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    this.form.controls.stateIds.setValue(next);
  }

  protected clearStates(): void {
    this.form.controls.stateIds.setValue([]);
  }

  protected stateName(id: number): string {
    return this.states().find((s) => s.stateId === id)?.stateName ?? String(id);
  }

  // Schedule modal
  protected readonly scheduleFor = signal<number | null>(null);
  protected scheduleDate = '';

  constructor() {
    afterNextRender(() => {
      this.load();
      this.formsApi.getForms().subscribe({
        next: (res) => this.forms.set((res.data ?? []).filter((f) => f.isActive)),
        error: () => this.forms.set([]),
      });
      this.statesApi.getStates().subscribe({
        next: (res) => this.states.set(res.data ?? []),
        error: () => this.states.set([]),
      });
      this.templatesApi.getTemplates().subscribe({
        next: (res) => this.templates.set((res.data ?? []).filter((t) => t.isActive)),
        error: () => this.templates.set([]),
      });
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getCampaigns(this.query).subscribe({
      next: (res) => {
        this.result.set(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load campaigns.');
        this.loading.set(false);
      },
    });
  }

  protected applyFilters(): void {
    this.query.page = 1;
    this.load();
  }

  protected sortBy(column: string): void {
    if (this.query.sortBy === column) {
      this.query.sortDescending = !this.query.sortDescending;
    } else {
      this.query.sortBy = column;
      this.query.sortDescending = true;
    }
    this.load();
  }

  protected goToPage(page: number): void {
    const total = this.result()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.query.page = page;
    this.load();
  }

  // --- Create / edit ------------------------------------------------------
  protected openCreate(): void {
    this.editingId.set(null);
    this.stateSearch.set('');
    this.form.reset({ campaignName: '', channel: 'SMS', formId: null, smsTemplateId: null, stateIds: [] });
    this.formOpen.set(true);
  }

  protected openEdit(c: CampaignSummary): void {
    this.editingId.set(c.campaignId);
    this.stateSearch.set('');
    this.form.reset({ campaignName: c.campaignName, channel: c.channel, formId: c.formId, smsTemplateId: null, stateIds: [] });
    this.formOpen.set(true);
    // Load full detail for the template + targeted states.
    this.api.getCampaign(c.campaignId).subscribe({
      next: (res) => {
        if (res.data) {
          this.form.patchValue({ smsTemplateId: res.data.smsTemplateId, stateIds: res.data.stateIds ?? [] });
        }
      },
    });
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const value = this.form.getRawValue();
    // An SMS template only applies to SMS campaigns; never send it for other channels.
    if (value.channel !== 'SMS') {
      value.smsTemplateId = null;
    }
    const id = this.editingId();
    const request$ = id == null ? this.api.create(value) : this.api.update(id, value);
    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        if (res.success) {
          this.formOpen.set(false);
          this.flash(id == null ? 'Campaign created.' : 'Campaign updated.');
          this.load();
        } else {
          this.flash(res.message || 'Save failed.', true);
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.flash(err?.error?.message || 'Save failed.', true);
      },
    });
  }

  // --- Lifecycle ----------------------------------------------------------
  protected start(id: number): void {
    this.runAction(id, this.api.start(id), 'Campaign started.');
  }

  protected stop(id: number): void {
    this.runAction(id, this.api.stop(id), 'Campaign stopped.');
  }

  protected retry(id: number): void {
    this.runAction(id, this.api.retry(id), 'Campaign retry triggered.');
  }

  protected remove(id: number): void {
    this.rowBusy.set(id);
    this.api.delete(id).subscribe({
      next: (res) => {
        this.rowBusy.set(null);
        if (res.success) {
          this.flash('Campaign deleted.');
          this.load();
        } else {
          this.flash(res.message || 'Delete failed.', true);
        }
      },
      error: (err) => {
        this.rowBusy.set(null);
        this.flash(err?.error?.message || 'Delete failed.', true);
      },
    });
  }

  protected openSchedule(id: number): void {
    this.scheduleFor.set(id);
    this.scheduleDate = '';
  }

  protected confirmSchedule(): void {
    const id = this.scheduleFor();
    if (id == null || !this.scheduleDate) return;
    const iso = new Date(this.scheduleDate).toISOString();
    this.rowBusy.set(id);
    this.api.schedule(id, { scheduledDate: iso }).subscribe({
      next: (res) => {
        this.rowBusy.set(null);
        this.scheduleFor.set(null);
        if (res.success) {
          this.flash('Campaign scheduled.');
          this.load();
        } else {
          this.flash(res.message || 'Schedule failed.', true);
        }
      },
      error: (err) => {
        this.rowBusy.set(null);
        this.scheduleFor.set(null);
        this.flash(err?.error?.message || 'Schedule failed.', true);
      },
    });
  }

  private runAction(id: number, request$: Observable<ApiResponse<CampaignDetail>>, ok: string): void {
    this.rowBusy.set(id);
    request$.subscribe({
      next: (res) => {
        this.rowBusy.set(null);
        if (res.success) {
          this.flash(ok);
          this.load();
        } else {
          this.flash(res.message || 'Action failed.', true);
        }
      },
      error: (err) => {
        this.rowBusy.set(null);
        this.flash(err?.error?.message || 'Action failed.', true);
      },
    });
  }

  // --- Status rules (mirror the backend state machine) --------------------
  protected canStart = (s: string) => ['Draft', 'Scheduled', 'Stopped', 'Failed'].includes(s);
  protected canStop = (s: string) => ['Running', 'Scheduled'].includes(s);
  protected canSchedule = (s: string) => ['Draft', 'Stopped'].includes(s);
  protected canRetry = (s: string) => ['Failed', 'Stopped'].includes(s);
  protected canEdit = (s: string) => ['Draft', 'Scheduled', 'Stopped'].includes(s);
  protected canDelete = (s: string) => ['Draft', 'Cancelled', 'Failed'].includes(s);

  /**
   * Why a campaign can't be deleted, or null when it can. Mirrors the backend's two
   * delete guards: a deletable status (Draft/Cancelled/Failed) AND no recipients/
   * activity. Used to keep the Delete button always visible but disabled-with-reason.
   */
  protected deleteBlockedReason(c: CampaignSummary): string | null {
    if (!this.canDelete(c.status)) {
      return 'Only Draft, Cancelled or Failed campaigns can be deleted.';
    }
    if (c.recipientCount > 0) {
      return 'This campaign has recipients or activity and cannot be deleted.';
    }
    return null;
  }

  protected statusClass(status: string): string {
    const s = (status ?? '').toLowerCase();
    if (['running'].includes(s)) return 'text-bg-success';
    if (['completed'].includes(s)) return 'text-bg-primary';
    if (['failed', 'cancelled'].includes(s)) return 'text-bg-danger';
    if (['scheduled'].includes(s)) return 'text-bg-info';
    if (['stopped'].includes(s)) return 'text-bg-warning';
    return 'text-bg-secondary';
  }

  private flash(text: string, isError = false): void {
    this.notice.set((isError ? '⚠ ' : '✓ ') + text);
    setTimeout(() => this.notice.set(null), 4000);
  }
}
