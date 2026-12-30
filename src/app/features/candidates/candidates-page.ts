import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { AccessService } from '../../core/services/access.service';
import { CandidateService } from '../../core/services/candidate.service';
import { StatesService } from '../../core/services/states.service';
import {
  CandidateCampaignOption,
  CandidateCount,
  CandidatePage,
  CandidateQuery,
  CandidateRow,
  CandidateStatus,
} from '../../core/models/candidate.models';
import { StateOption } from '../../core/models/sms-template.models';

const PAGE_SIZE = 25;
const MIN_SEARCH = 3;
const MAX_DOWNLOAD_ROWS = 200_000;

const STATUSES: readonly { value: CandidateStatus; label: string; hint: string; dates: string | null }[] = [
  { value: 'Skipped', label: 'Skipped', dates: 'Skipped',
    hint: 'A campaign meant to contact them but did not. They leave this list once that campaign reaches them.' },
  { value: 'SmsSent', label: 'SMS sent', dates: 'Sent', hint: 'An SMS campaign was sent to them.' },
  { value: 'Responded', label: 'Responded', dates: 'Submitted', hint: 'They completed the form.' },
  { value: 'NotResponded', label: 'Not responded', dates: 'Sent',
    hint: 'They were sent a message or passed to the dialer, and have not completed the form.' },
  { value: 'NotContacted', label: 'Not contacted yet', dates: null,
    hint: 'They are in the NSDC data and no campaign has contacted them. With a campaign chosen: that campaign has not.' },
];

const EMPTY: CandidateQuery = { status: '', reason: '', stateId: null, campaignId: null, from: '', to: '', search: '' };

/**
 * Candidates by what happened to them (skipped, sent to, answered ...), with a CSV download. View only: reference IDs
 * and states, never a name or a number. Nothing loads until a status or a reference ID is given, and the total is a
 * request of its own, because counting lakhs of people takes longer than listing the first few.
 */
@Component({
  selector: 'app-candidates-page',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, PortalNav],
  templateUrl: './candidates-page.html',
  styleUrl: './candidates-page.scss',
})
export class CandidatesPage {
  private readonly api = inject(CandidateService);
  private readonly router = inject(Router);
  protected readonly access = inject(AccessService);

  protected readonly statuses = STATUSES;
  protected readonly states = signal<StateOption[]>([]);
  protected readonly campaigns = signal<CandidateCampaignOption[]>([]);

  /** What the filter boxes hold; it takes effect with "Show". */
  protected draft: CandidateQuery = { ...EMPTY };
  /** What the list shows. */
  protected readonly shown = signal<CandidateQuery | null>(null);
  protected readonly shownStatus = computed(() => STATUSES.find((s) => s.value === this.shown()?.status) ?? null);

  protected readonly page = signal<CandidatePage | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly count = signal<CandidateCount | null>(null);
  protected readonly countState = signal<'none' | 'loading' | 'ready' | 'failed'>('none');
  protected readonly open = signal<ReadonlySet<string>>(new Set());
  protected readonly exporting = signal(false);
  protected readonly tooLong = computed(() => (this.count()?.entries ?? 0) > MAX_DOWNLOAD_ROWS);

  private listRequest?: Subscription;
  private countRequest?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.listRequest?.unsubscribe();
      this.countRequest?.unsubscribe();
    });
    inject(StatesService).getStates().subscribe({ next: (res) => this.states.set(res.data ?? []) });
    this.api.campaigns().subscribe({ next: (res) => this.campaigns.set(res.data ?? []) });

    // A link can open a ready list, e.g. /candidates?status=Skipped from the analytics page.
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    const status = STATUSES.find((s) => s.value === params.get('status'));
    if (status) {
      const day = (name: string) => (/^\d{4}-\d{2}-\d{2}$/.test(params.get(name) ?? '') ? params.get(name)! : '');
      this.draft = {
        ...EMPTY,
        status: status.value,
        reason: status.value === 'Skipped' ? params.get('reason') ?? '' : '',
        stateId: Number(params.get('stateId')) || null,
        campaignId: Number(params.get('campaignId')) || null,
        from: status.dates ? day('from') : '',
        to: status.dates ? day('to') : '',
      };
      this.show();
    }
  }

  protected draftDates(): string | null {
    return STATUSES.find((s) => s.value === this.draft.status)?.dates ?? null;
  }

  protected canShow(): boolean {
    const length = this.draft.search.trim().length;
    return (this.draft.status !== '' || length > 0) && (length === 0 || length >= MIN_SEARCH);
  }

  /** A date only goes with a status that has one; the reason chips belong to Skipped. */
  protected statusChanged(): void {
    if (this.draft.status !== 'Skipped') this.draft.reason = '';
    if (!this.draftDates()) this.draft.from = this.draft.to = '';
  }

  protected show(): void {
    if (!this.canShow()) return;
    if (this.draft.from && this.draft.to && this.draft.from > this.draft.to) {
      this.error.set('The start date must be on or before the end date.');
      return;
    }
    const query = { ...this.draft, search: this.draft.search.trim() };
    this.shown.set(query);
    this.page.set(null);
    this.load(1);
    this.loadCount(query);

    // The filters go in the address so the page can be reloaded or shared; the reference ID does not.
    void this.router.navigate([], {
      replaceUrl: true,
      queryParams: {
        status: query.status || null, reason: query.reason || null, stateId: query.stateId, campaignId: query.campaignId,
        from: query.from || null, to: query.to || null,
      },
    });
  }

  protected reset(): void {
    this.listRequest?.unsubscribe();
    this.countRequest?.unsubscribe();
    this.draft = { ...EMPTY };
    this.shown.set(null);
    this.page.set(null);
    this.count.set(null);
    this.countState.set('none');
    this.loading.set(false);
    this.error.set(null);
    void this.router.navigate([], { replaceUrl: true, queryParams: {} });
  }

  protected pickReason(reason: string): void {
    const query = this.shown();
    if (!query) return;
    this.draft = { ...query, reason: query.reason === reason ? '' : reason };
    this.show();
  }

  protected load(page: number): void {
    const query = this.shown();
    if (!query) return;
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.open.set(new Set());
    this.listRequest = this.api.list(query, page, PAGE_SIZE).subscribe({
      next: (res) => {
        this.page.set(res.data);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(err.error?.message || 'The list could not be loaded. Please try again.');
      },
    });
  }

  protected loadCount(query = this.shown()): void {
    if (!query) return;
    this.countRequest?.unsubscribe();
    this.count.set(null);
    this.countState.set('loading');
    this.countRequest = this.api.count(query).subscribe({
      next: (res) => {
        this.count.set(res.data);
        this.countState.set('ready');
      },
      error: () => this.countState.set('failed'),
    });
  }

  protected toggle(row: CandidateRow): void {
    const next = new Set(this.open());
    if (!next.delete(row.referenceId)) next.add(row.referenceId);
    this.open.set(next);
  }

  /** "Skipped in 2 campaigns", "3 records": what a closed row with several entries says. */
  protected summary(row: CandidateRow): string {
    const campaigns = new Set(row.entries.map((e) => e.campaignId)).size;
    return campaigns === 1 ? `${row.entries.length} records in 1 campaign` : `${campaigns} campaigns`;
  }

  /** One label when every entry has the same status, else the newest one. */
  protected status(row: CandidateRow): string {
    return row.entries[0]?.statusLabel ?? 'Not contacted yet';
  }

  protected tone(label: string): string {
    switch (label) {
      case 'Responded': return 'ok';
      case 'Skipped': return 'warn';
      case 'Not responded': return 'wait';
      case 'Not contacted yet': return 'none';
      default: return 'sent';
    }
  }

  protected download(): void {
    const query = this.shown();
    if (!query || this.exporting()) return;
    this.exporting.set(true);
    this.error.set(null);
    this.api.exportCsv(query).subscribe({
      next: (file) => {
        this.exporting.set(false);
        const now = new Date();
        const two = (n: number) => String(n).padStart(2, '0');
        const name = `candidates-${query.status || 'search'}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.csv`;
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: async (err: HttpErrorResponse) => {
        this.exporting.set(false);
        // The answer was asked for as a file, so the message arrives as one.
        let message: string | undefined;
        try {
          message = err.error instanceof Blob ? JSON.parse(await err.error.text()).message : undefined;
        } catch {
          message = undefined;
        }
        this.error.set(message || 'The list could not be downloaded. Please try again.');
      },
    });
  }
}
