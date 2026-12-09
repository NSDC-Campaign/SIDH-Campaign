import { Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CampaignPushPreview, PushCandidatePreview } from '../../../core/models/campaign.models';
import { CampaignService } from '../../../core/services/campaign.service';

/**
 * The review step every channel shares before contacting a campaign's
 * candidates: the follow-up funnel that produced the audience, who is included
 * by default, who is held back — already contacted by this campaign, or a
 * non-responder from an earlier one — and the ticks that opt them back in.
 *
 * Purely presentational. The parent loads the preview from the server and owns
 * the two tick lists (two-way bound here), then sends them with the push /
 * WhatsApp / SMS request so the server applies exactly what was reviewed.
 */
@Component({
  selector: 'app-audience-review',
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './audience-review.html',
})
export class AudienceReview {
  private readonly api = inject(CampaignService);

  readonly preview = input<CampaignPushPreview | null>(null);
  readonly loading = input(false);

  /**
   * The campaign, and the picker's narrowing the preview was made for (none = everyone), so the "didn't respond"
   * list can be paged and searched on the server. Without a campaign it pages through the names the preview carries.
   */
  readonly campaignId = input<number | null>(null);
  readonly referenceIds = input<string[]>([]);

  /** Rows per page of the "didn't respond" list. */
  readonly pendingPageSize = input(6);

  /**
   * The channel's own words for contacting someone, so the copy reads naturally:
   * "push" / "pushed to the dialer" for a push, "send" / "sent" for WhatsApp or SMS.
   */
  readonly verb = input('send');
  readonly pastVerb = input('sent');

  /** Two-way: earlier-campaign non-responders the operator ticked to include. */
  readonly includedPending = model<string[]>([]);

  /** Two-way: "Include all" — the whole non-responder group, not only the names shown. */
  readonly includeAllPending = model(false);

  /** Two-way: already-contacted candidates the operator ticked to send again. */
  readonly resend = model<string[]>([]);

  /** Two-way: candidates whose number is flagged as wrong, ticked to send to anyway. */
  readonly wrongNumber = model<string[]>([]);

  /**
   * The number the parent will actually contact, when it has its own rule (the push contacts nobody until something
   * is selected). Null = included plus ticked, as below.
   */
  readonly contactCount = input<number | null>(null);

  // The held-back lists open on request, so the review draws only counts and explanations until someone wants names.
  protected readonly showPending = signal(false);
  protected readonly showPushed = signal(false);
  protected readonly showWrong = signal(false);

  // The size of each group. A summary preview carries only the first names of each, so the counts come from the server.
  protected readonly includedCount = computed(() => { const p = this.preview(); return p ? p.includedCount ?? p.included.length : 0; });
  protected readonly pendingCount = computed(() => { const p = this.preview(); return p ? p.excludedPendingCount ?? p.excludedPending.length : 0; });
  protected readonly pushedCount = computed(() => { const p = this.preview(); return p ? p.excludedAlreadyPushedCount ?? p.excludedAlreadyPushed.length : 0; });
  protected readonly wrongCount = computed(() => { const p = this.preview(); return p ? p.excludedWrongNumberCount ?? (p.excludedWrongNumber?.length ?? 0) : 0; });

  /** Included by default, plus every candidate ticked back in. */
  readonly willContact = computed(() => {
    const own = this.contactCount();
    if (own != null) return own;
    const pending = this.includeAllPending() ? this.pendingCount() : this.includedPending().length;
    return this.preview() ? this.includedCount() + pending + this.resend().length + this.wrongNumber().length : 0;
  });

  // --- The "didn't respond" list, a page at a time --------------------------------------------------------------
  protected readonly pendingRows = signal<PushCandidatePreview[]>([]);
  protected readonly pendingPage = signal(1);
  /** Rows matching the search (the whole group when there is none). */
  protected readonly pendingMatches = signal(0);
  protected readonly pendingLoading = signal(false);
  protected readonly pendingError = signal<string | null>(null);
  protected pendingSearch = '';
  protected readonly pendingAppliedSearch = signal('');
  protected readonly pendingPages = computed(() => Math.max(1, Math.ceil(this.pendingMatches() / this.pendingPageSize())));

  // The server keeps the group for a minute for paging; after a new preview the first request asks it to work it out again.
  private pendingStale = true;
  private pendingRequest = 0;

  constructor() {
    // A new preview (the selection changed): back to page 1, without the search, from the new group.
    effect(() => {
      this.preview();
      untracked(() => {
        this.pendingStale = true;
        this.pendingSearch = '';
        this.pendingAppliedSearch.set('');
        this.pendingPage.set(1);
        if (this.showPending()) this.loadPendingPage();
      });
    });
  }

  protected togglePendingList(): void {
    const open = !this.showPending();
    this.showPending.set(open);
    if (open) this.loadPendingPage();
  }

  protected searchPending(): void {
    this.pendingAppliedSearch.set(this.pendingSearch.trim());
    this.pendingPage.set(1);
    this.loadPendingPage();
  }

  protected clearPendingSearch(): void {
    this.pendingSearch = '';
    this.searchPending();
  }

  protected goToPendingPage(page: number): void {
    if (page < 1 || page > this.pendingPages() || page === this.pendingPage()) return;
    this.pendingPage.set(page);
    this.loadPendingPage();
  }

  private loadPendingPage(): void {
    const pv = this.preview();
    if (!pv) return;
    const page = this.pendingPage();
    const size = this.pendingPageSize();
    const search = this.pendingAppliedSearch();
    const id = this.campaignId();
    this.pendingError.set(null);

    // Page 1 without a search is the start of the names the preview already carries (same order): no request.
    // Without a campaign to ask, every page comes from those names.
    const local = pv.excludedPending;
    const complete = local.length >= this.pendingCount();
    if (id == null || (!search && (complete || page * size <= local.length))) {
      const term = search.toLowerCase();
      const matching = term
        ? local.filter((c) => c.referenceId.toLowerCase().includes(term) || (c.name ?? '').toLowerCase().includes(term))
        : local;
      this.pendingRows.set(matching.slice((page - 1) * size, page * size));
      this.pendingMatches.set(term || id == null ? matching.length : this.pendingCount());
      return;
    }

    const request = ++this.pendingRequest;
    const refresh = this.pendingStale;
    this.pendingLoading.set(true);
    this.api.getPendingPage(id, { referenceIds: this.referenceIds(), search, page, pageSize: size, refresh }).subscribe({
      next: (res) => {
        if (request !== this.pendingRequest) return;   // a later page or search was asked for meanwhile
        this.pendingStale = false;
        this.pendingRows.set(res.data?.items ?? []);
        this.pendingMatches.set(res.data?.total ?? 0);
        this.pendingLoading.set(false);
      },
      error: (err) => {
        if (request !== this.pendingRequest) return;
        this.pendingError.set(err?.error?.message || 'Could not load the list.');
        this.pendingLoading.set(false);
      },
    });
  }

  protected isPendingIncluded(referenceId: string): boolean {
    return this.includeAllPending() || this.includedPending().includes(referenceId);
  }

  protected togglePending(referenceId: string, include: boolean): void {
    if (this.includeAllPending()) return;   // "Include all" is undone with Undo or None, not row by row
    this.includedPending.update((refs) =>
      include ? [...new Set([...refs, referenceId])] : refs.filter((r) => r !== referenceId),
    );
  }

  /** Ticks the rows on this page (ticks on other pages stay); None clears every tick and "Include all". */
  protected toggleAllPending(include: boolean): void {
    if (!include) {
      this.includeAllPending.set(false);
      this.includedPending.set([]);
      return;
    }
    this.includedPending.update((refs) => [...new Set([...refs, ...this.pendingRows().map((c) => c.referenceId)])]);
  }

  /** The whole group, however long, without listing it: the server lets every non-responder through. */
  protected setIncludeAllPending(on: boolean): void {
    this.includedPending.set([]);
    this.includeAllPending.set(on);
  }

  protected isResendIncluded(referenceId: string): boolean {
    return this.resend().includes(referenceId);
  }

  protected toggleResend(referenceId: string, include: boolean): void {
    this.resend.update((refs) =>
      include ? [...new Set([...refs, referenceId])] : refs.filter((r) => r !== referenceId),
    );
  }

  protected toggleAllResend(include: boolean): void {
    this.resend.set(include ? (this.preview()?.excludedAlreadyPushed ?? []).map((c) => c.referenceId) : []);
  }

  /** "Push" / "Send" for headings. */
  protected readonly verbTitle = computed(() => {
    const v = this.verb();
    return v.charAt(0).toUpperCase() + v.slice(1);
  });

  protected isWrongNumberIncluded(referenceId: string): boolean {
    return this.wrongNumber().includes(referenceId);
  }

  protected toggleWrongNumber(referenceId: string, include: boolean): void {
    this.wrongNumber.update((refs) =>
      include ? [...new Set([...refs, referenceId])] : refs.filter((r) => r !== referenceId),
    );
  }

  protected wrongNumberLabel(reason: string | null | undefined): string {
    return reason === 'InvalidNumber' ? 'Invalid number' : 'Wrong number';
  }
}
