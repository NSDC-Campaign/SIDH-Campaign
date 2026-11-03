import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { AccessService } from '../../core/services/access.service';
import { SuppressionService } from '../../core/services/suppression.service';
import { PagedResult } from '../../core/models/paged-result';
import { SUPPRESSION_CHANNELS, Suppression, SuppressionChannel } from '../../core/models/suppression.models';

/**
 * The do-not-contact list. Everyone on it for a channel is skipped by every campaign, send, retry and
 * push on that channel. People can add themselves from the link in their form ("Do not contact me");
 * staff use this page to record a request received by phone or e-mail, and to correct a mistake.
 * Only reference IDs are held here: never a name or a phone number.
 */
@Component({
  selector: 'app-suppressions-page',
  imports: [FormsModule, DatePipe, RouterLink, PortalNav],
  templateUrl: './suppressions-page.html',
})
export class SuppressionsPage {
  private readonly api = inject(SuppressionService);
  protected readonly access = inject(AccessService);

  protected readonly channels = SUPPRESSION_CHANNELS;
  protected readonly rows = signal<PagedResult<Suppression> | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; error: boolean } | null>(null);

  // filters
  protected search = '';
  protected channelFilter = '';
  protected includeRemoved = false;
  protected readonly page = signal(1);

  // add form
  protected newReference = '';
  protected newChannel: SuppressionChannel = 'All';
  protected newNote = '';

  protected readonly canChange = computed(() => this.access.can('CampaignOperations'));

  constructor() {
    this.load();
  }

  protected channelLabel(value: string): string {
    return this.channels.find((c) => c.value === value)?.label ?? value;
  }

  protected reasonLabel(reason: string): string {
    switch (reason) {
      case 'CandidateRequest': return 'The person asked (form link)';
      case 'StaffRecorded': return 'Recorded by staff';
      case 'ClientInstruction': return 'Client instruction';
      default: return reason;
    }
  }

  protected applyFilters(): void {
    this.page.set(1);
    this.load();
  }

  protected goToPage(p: number): void {
    this.page.set(p);
    this.load();
  }

  protected add(): void {
    const referenceId = this.newReference.trim();
    if (!referenceId || this.busy()) return;
    this.busy.set(true);
    this.api
      .add({ referenceId, channel: this.newChannel, reason: 'StaffRecorded', note: this.newNote.trim() || undefined })
      .subscribe({
        next: (res) => {
          this.busy.set(false);
          this.flash(res.message || 'Added.', false);
          this.newReference = '';
          this.newNote = '';
          this.page.set(1);
          this.load();
        },
        error: (err) => {
          this.busy.set(false);
          this.flash(err?.error?.message || 'Could not add this person.', true);
        },
      });
  }

  protected remove(row: Suppression): void {
    if (this.busy()) return;
    const ok = confirm(
      `Remove ${row.referenceId} from the do-not-contact list for ${this.channelLabel(row.channel)}?\n\n` +
        'They can be contacted again by campaigns on that channel. Only do this if the person has said so, or the entry was a mistake.',
    );
    if (!ok) return;
    this.busy.set(true);
    this.api.remove(row.suppressionId).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.flash(res.message || 'Removed.', false);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.message || 'Could not remove this entry.', true);
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .list({ page: this.page(), pageSize: 20, search: this.search, channel: this.channelFilter || undefined, includeRemoved: this.includeRemoved })
      .subscribe({
        next: (res) => {
          this.rows.set(res.data ?? null);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.flash(err?.error?.message || 'Could not load the list.', true);
        },
      });
  }

  private flash(text: string, error: boolean): void {
    this.message.set({ text, error });
    setTimeout(() => this.message.set(null), 6000);
  }
}
