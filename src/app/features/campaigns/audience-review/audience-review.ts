import { Component, computed, input, model, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CampaignPushPreview } from '../../../core/models/campaign.models';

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
  readonly preview = input<CampaignPushPreview | null>(null);
  readonly loading = input(false);

  /**
   * The channel's own words for contacting someone, so the copy reads naturally:
   * "push" / "pushed to Ozonetel" for a push, "send" / "sent" for WhatsApp or SMS.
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

  protected isPendingIncluded(referenceId: string): boolean {
    return this.includeAllPending() || this.includedPending().includes(referenceId);
  }

  protected togglePending(referenceId: string, include: boolean): void {
    if (this.includeAllPending()) return;   // "Include all" is undone with Undo or None, not row by row
    this.includedPending.update((refs) =>
      include ? [...new Set([...refs, referenceId])] : refs.filter((r) => r !== referenceId),
    );
  }

  /** Ticks the names shown (a long group shows its first 100); None clears every tick and "Include all". */
  protected toggleAllPending(include: boolean): void {
    if (!include) this.includeAllPending.set(false);
    this.includedPending.set(include ? (this.preview()?.excludedPending ?? []).map((c) => c.referenceId) : []);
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
