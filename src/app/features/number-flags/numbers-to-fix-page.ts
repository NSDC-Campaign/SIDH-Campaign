import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { ExportButton } from '../../shared/export-button/export-button';
import { AccessService } from '../../core/services/access.service';
import { NumberFlagService } from '../../core/services/number-flag.service';
import { StatesService } from '../../core/services/states.service';
import { PagedResult } from '../../core/models/paged-result';
import { NUMBER_FLAG_REASONS, NumberFlag, NumberFlagQuery } from '../../core/models/number-flag.models';
import { StateOption } from '../../core/models/sms-template.models';

/**
 * Numbers to fix. When an agent marks a dialer call "Wrong Number" or "Invalid Num", the candidate is flagged and left
 * out of every later campaign on every channel, so their form link cannot reach whoever the number belongs to now.
 * SIDH cannot take corrections from here, so this page lists the flags by state, exports them for SIDH, and clears a
 * flag (with a note) once SIDH has the right number. A later call the agent marks as answered clears it too.
 * Only reference IDs are held: never a name or a phone number.
 */
@Component({
  selector: 'app-numbers-to-fix-page',
  imports: [FormsModule, DatePipe, RouterLink, PortalNav, ExportButton],
  templateUrl: './numbers-to-fix-page.html',
})
export class NumbersToFixPage {
  private readonly api = inject(NumberFlagService);
  private readonly statesApi = inject(StatesService);
  protected readonly access = inject(AccessService);

  protected readonly reasons = NUMBER_FLAG_REASONS;
  protected readonly states = signal<StateOption[]>([]);
  protected readonly rows = signal<PagedResult<NumberFlag> | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; error: boolean } | null>(null);
  /** Set when the list loaded but SIDH did not answer, so states are missing. */
  protected readonly notice = signal<string | null>(null);

  // filters
  protected search = '';
  protected stateFilter: number | null = null;
  protected reasonFilter = '';
  protected includeCleared = false;
  protected readonly page = signal(1);
  /** The filters the list on screen was loaded with; the Excel file uses the same ones. */
  private listQuery: NumberFlagQuery = { page: 1, pageSize: 25 };
  protected readonly exportRequest = () => this.api.exportExcel(this.listQuery);

  // clearing one flag (inline, with a required note)
  protected readonly clearingId = signal<number | null>(null);
  protected clearNote = '';

  protected readonly canChange = computed(() => this.access.can('CampaignOperations'));

  constructor() {
    this.statesApi.getStates().subscribe({
      next: (res) => this.states.set([...(res.data ?? [])].sort((a, b) => a.stateName.localeCompare(b.stateName))),
    });
    this.load();
  }

  protected applyFilters(): void {
    this.page.set(1);
    this.load();
  }

  protected goToPage(p: number): void {
    this.page.set(p);
    this.load();
  }

  protected startClear(row: NumberFlag): void {
    this.clearingId.set(row.numberFlagId);
    this.clearNote = '';
  }

  protected cancelClear(): void {
    this.clearingId.set(null);
    this.clearNote = '';
  }

  protected confirmClear(row: NumberFlag): void {
    const note = this.clearNote.trim();
    if (note.length < 3 || this.busy()) return;
    this.busy.set(true);
    this.api.clear(row.numberFlagId, note).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.cancelClear();
        this.flash(res.message || 'Flag cleared.', false);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.message || 'Could not clear this flag.', true);
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    const query: NumberFlagQuery = {
      page: this.page(),
      pageSize: 25,
      search: this.search,
      stateId: this.stateFilter,
      reason: this.reasonFilter || undefined,
      includeCleared: this.includeCleared,
    };
    this.api.list(query).subscribe({
      next: (res) => {
        this.listQuery = query;
        this.rows.set(res.data ?? null);
        this.notice.set(res.message && res.message !== 'Success' ? res.message : null);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.flash(err?.error?.message || 'Could not load the list.', true);
      },
    });
  }

  protected exportFailed(message: string | null): void {
    if (message) this.flash(message, true);
  }

  private flash(text: string, error: boolean): void {
    this.message.set({ text, error });
    setTimeout(() => this.message.set(null), 6000);
  }
}
