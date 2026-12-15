import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { AccessService } from '../../core/services/access.service';
import { NsdcSyncService } from '../../core/services/nsdc-sync.service';
import { NsdcStateRow, NsdcSyncRun, NsdcSyncStatus } from '../../core/models/nsdc-sync.models';

/**
 * Candidate data sync. Once a quarter (only while a user has turned on "Automatic sync", which is off by default) and on
 * "Sync now", the API copies all certified candidates from NSDC into the
 * app's database (names and phone numbers encrypted), and campaigns read them from there. A permitted user can also
 * sync only some states, or only the certificates issued in some dates ("Sync by date", by default since the last full
 * sync; it adds and updates candidates but never marks anyone not seen). This page shows what is stored per state and when each state was last synced, the last runs
 * and their counts, and anything still to set up. Counts only: no names or numbers are shown.
 */
@Component({
  selector: 'app-candidate-sync-page',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, PortalNav],
  templateUrl: './candidate-sync-page.html',
})
export class CandidateSyncPage {
  private readonly api = inject(NsdcSyncService);
  protected readonly access = inject(AccessService);

  protected readonly status = signal<NsdcSyncStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly starting = signal(false);
  protected readonly message = signal<{ text: string; error: boolean } | null>(null);

  protected readonly canStart = computed(() => this.access.can('CandidateDirectory'));

  /** True while a run is waiting or running; the page then refreshes itself. */
  protected readonly active = computed(() =>
    (this.status()?.runs ?? []).some((r) => r.status === 'Queued' || r.status === 'Running'),
  );

  protected readonly lastSuccess = computed(() => (this.status()?.runs ?? []).find((r) => r.status === 'Succeeded') ?? null);

  // --- Sync selected states: a searchable multi-select ---------------------
  protected readonly pickerOpen = signal(false);
  protected readonly stateSearch = signal('');
  protected readonly selectedStates = signal<string[]>([]);

  protected readonly filteredStates = computed(() => {
    const term = this.stateSearch().trim().toLowerCase();
    const all = this.status()?.stateOptions ?? [];
    return term ? all.filter((s) => s.toLowerCase().includes(term)) : all;
  });

  /** The per-state table: candidates held and when each state was last synced. */
  protected readonly stateRows = computed(() => this.status()?.perState ?? []);

  protected isStateSelected(state: string): boolean {
    return this.selectedStates().includes(state);
  }

  protected toggleState(state: string): void {
    this.selectedStates.update((list) => (list.includes(state) ? list.filter((s) => s !== state) : [...list, state]));
  }

  /** Selects every state the search shows. */
  protected selectShown(): void {
    this.selectedStates.update((list) => [...new Set([...list, ...this.filteredStates()])]);
  }

  protected clearStates(): void {
    this.selectedStates.set([]);
  }

  protected togglePicker(): void {
    this.pickerOpen.update((open) => !open);
    if (this.pickerOpen()) this.datesOpen.set(false);
  }

<<<<<<< Updated upstream
  /** The state whose row "Sync" link was just pressed, while its request is on its way. */
  protected readonly syncingState = signal<string | null>(null);

  /**
   * The "Sync" link of a row: syncs that one state at once. The result message sits at the top of the page,
   * far above the table, so the page scrolls up to it.
   */
  protected syncOne(state: string): void {
    if (this.starting() || this.active()) return;
    this.syncingState.set(state);
    this.start([state], undefined, () => {
      this.syncingState.set(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
=======
  /** Opens the picker with this state chosen (the "Sync" link of a row). */
  protected pickState(state: string): void {
    if (!this.isStateSelected(state)) this.toggleState(state);
    this.datesOpen.set(false);
    this.pickerOpen.set(true);
>>>>>>> Stashed changes
  }

  // --- Sync by date: certificates issued in a date range ----------------------
  protected readonly datesOpen = signal(false);
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  /** 'all': every state; 'some': only the states chosen in the list. */
  protected readonly dateStates = signal<'all' | 'some'>('all');

  /** Opens the panel with the default range: since the last full sync (or the last 30 days if none has finished) to today. */
  protected toggleDates(): void {
    const open = !this.datesOpen();
    this.datesOpen.set(open);
    if (!open) return;
    this.pickerOpen.set(false);
    const s = this.status();
    const today = s?.todayIst ?? new Date().toISOString().slice(0, 10);
    this.toDate.set(today);
    this.fromDate.set(s?.defaultFromDate ?? shiftDate(today, -30));
    this.dateStates.set('all');
  }

  /** What is wrong with the chosen dates and states, mirroring the API's checks; null when they can be synced. */
  protected readonly dateProblem = computed(() => {
    const from = this.fromDate();
    const to = this.toDate();
    const s = this.status();
    if (!from || !to) return 'Choose both a From date and a To date.';
    if (from > to) return 'The From date must be on or before the To date.';
    if (s && to > s.todayIst) return 'The To date cannot be later than today.';
    const months = s?.maxDateRangeMonths ?? 12;
    if (to > shiftDate(from, 0, months)) return `Choose at most ${months} months. For more, use Sync all states.`;
    if (this.dateStates() === 'some' && this.selectedStates().length === 0) return 'Choose at least one state.';
    return null;
  });

  protected syncByDate(): void {
    if (this.starting() || this.dateProblem()) return;
    const states = this.dateStates() === 'some' ? this.selectedStates() : [];
    this.start(
      states,
      () => {
        this.datesOpen.set(false);
        this.selectedStates.set([]);
        this.stateSearch.set('');
      },
      this.fromDate(),
      this.toDate(),
    );
  }

  protected syncStates(): void {
    const states = this.selectedStates();
    if (this.starting() || states.length === 0) return;
    this.start(states, () => {
      this.selectedStates.set([]);
      this.stateSearch.set('');
      this.pickerOpen.set(false);
    });
  }

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.load();
    // While a sync is in progress, refresh every 10 seconds so its counts move.
    this.timer = setInterval(() => {
      if (this.active()) this.load(true);
    }, 10000);
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) clearInterval(this.timer);
    });
  }

  protected refresh(): void {
    this.load();
  }

  protected syncNow(): void {
    if (this.starting()) return;
    this.start([]);
  }

<<<<<<< Updated upstream
  /** done: only when the sync was queued. always: after the answer, whatever it was. */
  private start(states: string[], done?: () => void, always?: () => void): void {
=======
  private start(states: string[], done?: () => void, fromDate: string | null = null, toDate: string | null = null): void {
>>>>>>> Stashed changes
    this.starting.set(true);
    this.api.runNow(states, fromDate, toDate).subscribe({
      next: (res) => {
        this.starting.set(false);
        if (res.data?.queued) done?.();
        this.flash(res.message || 'Sync queued.', false);
        this.load(true);
        always?.();
      },
      error: (err) => {
        this.starting.set(false);
        this.flash(err?.error?.message || 'Could not start the sync.', true);
        always?.();
      },
    });
  }

  // --- Automatic sync switch (off by default) ---------------------------------
  protected readonly savingAuto = signal(false);

  protected toggleAutoSync(event: Event): void {
    const input = event.target as HTMLInputElement;
    const enabled = input.checked;
    if (this.savingAuto()) return;
    this.savingAuto.set(true);
    this.api.setAutoSync(enabled).subscribe({
      next: (res) => {
        this.savingAuto.set(false);
        this.flash(res.message || (enabled ? 'Automatic sync is on.' : 'Automatic sync is off.'), false);
        this.load(true);
      },
      error: (err) => {
        this.savingAuto.set(false);
        input.checked = !enabled;
        this.flash(err?.error?.message || 'Could not change automatic sync.', true);
      },
    });
  }

  /** How long a run took (or has taken so far), e.g. "4 min 12 s". */
  protected duration(run: NsdcSyncRun): string {
    if (!run.startedAt) return '';
    const end = run.finishedAt ? new Date(run.finishedAt).getTime() : Date.now();
    const seconds = Math.max(0, Math.round((end - new Date(run.startedAt).getTime()) / 1000));
    const minutes = Math.floor(seconds / 60);
    return minutes > 0 ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
  }

  protected badge(status: string): string {
    switch (status) {
      case 'Succeeded':
        return 'text-bg-success';
      case 'Failed':
        return 'text-bg-danger';
      case 'Running':
        return 'text-bg-primary';
      default:
        return 'text-bg-secondary';
    }
  }

  private load(quiet = false): void {
    if (!quiet) this.loading.set(true);
    this.api.status().subscribe({
      next: (res) => {
        this.status.set(res.data ?? null);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (!quiet) this.flash(err?.error?.message || 'Could not load the sync status.', true);
      },
    });
  }

  private flash(text: string, error: boolean): void {
    this.message.set({ text, error });
  }

  /** How a run was started: "Scheduled", "Sync now", the states it synced, and its certificate dates. */
  protected how(r: NsdcSyncRun): string {
    let states = '';
    if (r.states.length > 0) {
      const shown = r.states.slice(0, 3).join(', ');
      states = r.states.length > 3 ? `States: ${shown} +${r.states.length - 3}` : `States: ${shown}`;
    }
    if (r.fromDate && r.toDate) {
      return `By date: ${dayText(r.fromDate)} – ${dayText(r.toDate)} · ${states || 'all states'}`;
    }
    if (states) return states;
    return r.trigger === 'Manual' ? 'Sync now (all states)' : 'Scheduled (all states)';
  }

  /** A yyyy-MM-dd date as "1 Dec 2026". */
  protected day(iso: string | null): string {
    return iso ? dayText(iso) : '';
  }

  protected stateLabel(row: NsdcStateRow): string {
    return row.state || 'State blank or unknown';
  }
}

/** A yyyy-MM-dd date moved by some days and months (months as C#'s AddMonths: the day is kept or cut to the month's end). */
function shiftDate(iso: string, days = 0, months = 0): string {
  const [y, m, d] = iso.split('-').map(Number);
  const firstOfMonth = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const dt = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth(), Math.min(d, lastDay)));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** A yyyy-MM-dd date as "1 Dec 2026", without time-zone shifts. */
function dayText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}
