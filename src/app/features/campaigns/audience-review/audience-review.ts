import { Component, computed, input, model } from '@angular/core';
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

  /** Two-way: already-contacted candidates the operator ticked to send again. */
  readonly resend = model<string[]>([]);

  /** Two-way: candidates whose number is flagged as wrong, ticked to send to anyway. */
  readonly wrongNumber = model<string[]>([]);

  /** Included by default, plus every candidate ticked back in. */
  readonly willContact = computed(() => {
    const p = this.preview();
    return p ? p.included.length + this.includedPending().length + this.resend().length + this.wrongNumber().length : 0;
  });

  protected isPendingIncluded(referenceId: string): boolean {
    return this.includedPending().includes(referenceId);
  }

  protected togglePending(referenceId: string, include: boolean): void {
    this.includedPending.update((refs) =>
      include ? [...new Set([...refs, referenceId])] : refs.filter((r) => r !== referenceId),
    );
  }

  protected toggleAllPending(include: boolean): void {
    this.includedPending.set(include ? (this.preview()?.excludedPending ?? []).map((c) => c.referenceId) : []);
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
