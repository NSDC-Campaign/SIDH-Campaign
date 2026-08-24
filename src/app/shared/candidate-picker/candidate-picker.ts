import { Component, afterNextRender, computed, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SidhService } from '../../core/services/sidh.service';
import { SidhCandidateSummary } from '../../core/models/sidh.models';
import { MaskPhonePipe } from '../pipes/mask-phone.pipe';

/**
 * Reusable SIDH candidate list: paginated, searchable, with single / multi /
 * select-all selection. The selected ReferenceIds are exposed via the `selected`
 * model so parents (the Candidates page, the campaign Execute panel) can consume
 * them. Candidates are fetched live from SIDH and never stored.
 */
@Component({
  selector: 'app-candidate-picker',
  imports: [FormsModule, MaskPhonePipe],
  templateUrl: './candidate-picker.html',
  styleUrl: './candidate-picker.scss',
})
export class CandidatePicker {
  private readonly sidh = inject(SidhService);

  readonly pageSize = input(10);
  /** Two-way: the selected reference ids. */
  readonly selected = model<string[]>([]);
  /**
   * When non-empty, only candidates in these states are listed. Used so a
   * campaign's picker shows exactly the candidates that campaign can target —
   * otherwise an operator could tick someone the server would silently drop.
   */
  readonly allowedStates = input<string[]>([]);

  /**
   * When non-null, only these reference ids are listed — the caller has already
   * worked out which candidates are eligible (e.g. a campaign's resolved audience
   * after its follow-up rule). Deliberately kept as a plain id list so this stays
   * a generic picker; null means "no such restriction", which is not the same as
   * an empty list (that legitimately means nothing is eligible).
   */
  readonly allowedReferenceIds = input<string[] | null>(null);

  protected readonly candidates = signal<SidhCandidateSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly searchTerm = signal('');
  protected search = '';

  protected readonly filtered = computed<SidhCandidateSummary[]>(() => {
    let list = this.candidates();

    // Restrictions first, so the search box only ever searches within the
    // candidates this picker is actually allowed to offer.
    const states = this.allowedStates().map((s) => s.trim().toLowerCase()).filter((s) => s.length > 0);
    if (states.length > 0) {
      list = list.filter((c) => c.state != null && states.includes(c.state.trim().toLowerCase()));
    }

    const allowedIds = this.allowedReferenceIds();
    if (allowedIds != null) {
      const ids = new Set(allowedIds.map((r) => r.trim().toLowerCase()));
      list = list.filter((c) => ids.has(c.referenceId.trim().toLowerCase()));
    }

    const term = this.searchTerm().toLowerCase();
    if (!term) return list;
    return list.filter((c) =>
      `${c.referenceId} ${c.name ?? ''} ${c.phone ?? ''} ${c.gender ?? ''} ${c.state ?? ''}`
        .toLowerCase()
        .includes(term),
    );
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));

  protected readonly paged = computed<SidhCandidateSummary[]>(() => {
    const size = this.pageSize();
    const start = (this.page() - 1) * size;
    return this.filtered().slice(start, start + size);
  });

  protected readonly allFilteredSelected = computed<boolean>(() => {
    const rows = this.filtered();
    if (rows.length === 0) return false;
    const set = new Set(this.selected());
    return rows.every((c) => set.has(c.referenceId));
  });

  constructor() {
    afterNextRender(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.sidh.getCandidates().subscribe({
      next: (res) => {
        this.candidates.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load candidates from SIDH.');
        this.loading.set(false);
      },
    });
  }

  protected applySearch(): void {
    this.searchTerm.set(this.search.trim());
    this.page.set(1);
  }

  protected goToPage(target: number): void {
    if (target < 1 || target > this.totalPages()) return;
    this.page.set(target);
  }

  protected isSelected(referenceId: string): boolean {
    return this.selected().includes(referenceId);
  }

  protected toggle(referenceId: string): void {
    const set = new Set(this.selected());
    if (set.has(referenceId)) set.delete(referenceId);
    else set.add(referenceId);
    this.selected.set([...set]);
  }

  protected toggleAll(): void {
    const rows = this.filtered();
    const set = new Set(this.selected());
    if (this.allFilteredSelected()) {
      rows.forEach((c) => set.delete(c.referenceId));
    } else {
      rows.forEach((c) => set.add(c.referenceId));
    }
    this.selected.set([...set]);
  }

  protected clear(): void {
    this.selected.set([]);
  }
}
