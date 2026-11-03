import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { ContactHistoryService } from '../../core/services/contact-history.service';
import { ContactHistory } from '../../core/models/contact-history.models';

/**
 * How often one person has been contacted: a total, a count per channel (SMS, WhatsApp, calls), the campaigns involved
 * and the newest contacts. Looked up by reference ID, which is also the only identifier shown: never a name or a number.
 * Every look-up is recorded in the audit trail by the API.
 */
@Component({
  selector: 'app-contact-history-page',
  imports: [FormsModule, DatePipe, RouterLink, PortalNav],
  templateUrl: './contact-history-page.html',
})
export class ContactHistoryPage {
  private readonly api = inject(ContactHistoryService);
  private readonly router = inject(Router);

  protected reference = '';
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly history = signal<ContactHistory | null>(null);

  constructor() {
    // A link from elsewhere can open the page already looking at one person: /contact-history?ref=SIDH005
    const ref = inject(ActivatedRoute).snapshot.queryParamMap.get('ref');
    if (ref) {
      this.reference = ref;
      this.lookUp();
    }
  }

  protected submit(): void {
    const ref = this.reference.trim();
    if (!ref) return;
    void this.router.navigate([], { queryParams: { ref }, replaceUrl: true });
    this.lookUp();
  }

  private lookUp(): void {
    const ref = this.reference.trim();
    if (!ref || this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.history.set(null);
    this.api.get(ref).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.success && res.data) this.history.set(res.data);
        else this.error.set(res.message || 'Could not load the history.');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message ?? 'Could not load the history.');
      },
    });
  }

  protected channelLabel(channel: string): string {
    return channel === 'Voice' ? 'Calls' : channel;
  }

  protected optOutLabel(channel: string): string {
    return channel === 'All' ? 'all channels' : this.channelLabel(channel);
  }

  protected outcomeLabel(outcome: string): string {
    return outcome === 'Reached' ? 'Reached' : outcome === 'Failed' ? 'Failed' : 'Not confirmed';
  }

  protected outcomeClass(outcome: string): string {
    return outcome === 'Reached' ? 'text-bg-success' : outcome === 'Failed' ? 'text-bg-danger' : 'text-bg-secondary';
  }
}
