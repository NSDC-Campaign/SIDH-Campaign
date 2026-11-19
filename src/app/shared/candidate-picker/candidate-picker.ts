import { Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CampaignService } from '../../core/services/campaign.service';
import { CampaignCandidateRow } from '../../core/models/campaign.models';

/**
 * A campaign's candidates, one page at a time from the server (searched there by reference ID or name), so the browser
 * never holds the whole list — with 1.2 lakh candidates that was tens of MB. Only the campaign's own audience is listed
 * (its states and follow-up rule, without people who already answered or opted out), and phones arrive masked.
 *
 * Selection is either the ticked reference IDs (`selected`) or "Select all" (`allSelected`), which stands for the whole
 * audience without listing it. Nothing ticked means nothing selected: the parent decides what that allows.
 */
@Component({
  selector: 'app-candidate-picker',
  imports: [FormsModule, DecimalPipe],
  templateUrl: './candidate-picker.html',
  styleUrl: './candidate-picker.scss',
})
export class CandidatePicker {
  private readonly api = inject(CampaignService);

  /** The campaign whose audience is listed. Null (e.g. before a campaign is chosen) lists nothing. */
  readonly campaignId = input<number | null>(null);
  readonly pageSize = input(10);
  /** Two-way: the ticked reference IDs (empty while "Select all" is on). */
  readonly selected = model<string[]>([]);
  /** Two-way: "Select all" — every candidate in the campaign's audience. */
  readonly allSelected = model(false);

  protected readonly rows = signal<CampaignCandidateRow[]>([]);
  protected readonly total = signal(0);
  /** The whole audience, whatever the search: what "Select all" selects. */
  protected readonly audienceTotal = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected search = '';
  private appliedSearch = '';

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));

  /** How many are selected: the whole audience with "Select all", otherwise the ticks. */
  protected readonly selectedCount = computed(() => (this.allSelected() ? this.audienceTotal() : this.selected().length));

  protected readonly pageAllTicked = computed(() => {
    const rows = this.rows();
    if (this.allSelected()) return rows.length > 0;
    const set = new Set(this.selected());
    return rows.length > 0 && rows.every((r) => set.has(r.referenceId));
  });

  constructor() {
    // Load when the campaign is known, and again from page 1 if it changes.
    effect(() => {
      const id = this.campaignId();
      untracked(() => {
        this.page.set(1);
        this.load(id);
      });
    });
  }

  protected load(id: number | null = this.campaignId()): void {
    if (id == null || !(id > 0)) {
      this.rows.set([]);
      this.total.set(0);
      this.audienceTotal.set(0);
      this.loading.set(false);
      this.error.set('Choose a campaign first.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.api.getCampaignCandidates(id, this.appliedSearch, this.page(), this.pageSize()).subscribe({
      next: (res) => {
        const data = res.data;
        this.rows.set(data?.items ?? []);
        this.total.set(data?.total ?? 0);
        this.audienceTotal.set(data?.audienceTotal ?? 0);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.status === 403
          ? 'You do not have access to the candidate list.'
          : 'Could not load candidates from SIDH.');
        this.loading.set(false);
      },
    });
  }

  protected applySearch(): void {
    this.appliedSearch = this.search.trim();
    this.page.set(1);
    this.load();
  }

  protected goToPage(target: number): void {
    if (target < 1 || target > this.totalPages()) return;
    this.page.set(target);
    this.load();
  }

  protected isSelected(referenceId: string): boolean {
    return this.allSelected() || this.selected().includes(referenceId);
  }

  protected toggle(referenceId: string): void {
    if (this.allSelected()) return;   // "Select all" is undone with Clear, not row by row
    const set = new Set(this.selected());
    if (set.has(referenceId)) set.delete(referenceId);
    else set.add(referenceId);
    this.selected.set([...set]);
  }

  /** Ticks or unticks the rows on this page. */
  protected togglePage(): void {
    if (this.allSelected()) return;
    const set = new Set(this.selected());
    const rows = this.rows();
    if (this.pageAllTicked()) rows.forEach((r) => set.delete(r.referenceId));
    else rows.forEach((r) => set.add(r.referenceId));
    this.selected.set([...set]);
  }

  protected selectAll(): void {
    this.selected.set([]);
    this.allSelected.set(true);
  }

  protected clear(): void {
    this.allSelected.set(false);
    this.selected.set([]);
  }

  protected groupLabel(group: string): string | null {
    switch (group) {
      case 'AlreadyPushed': return 'already contacted';
      case 'Pending': return "didn't respond earlier";
      case 'WrongNumber': return 'wrong number';
      default: return null;
    }
  }
}
