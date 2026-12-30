import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { AccessService } from '../../core/services/access.service';
import { NsdcSyncService } from '../../core/services/nsdc-sync.service';
import { NsdcStateRow, NsdcSyncRun, NsdcSyncStatus } from '../../core/models/nsdc-sync.models';

/** One line of a calculation: its sign ('' for the starting number), what it is, and the number. */
interface CalcLine {
  sign: '' | '+' | '−' | '=';
  label: string;
  hint?: string;
  value: number;
}

/**
 * Candidate data sync. Twice a year (1 January and 1 July) and on "Sync all states", the API copies all certified candidates from NSDC into the
 * app's database (names and phone numbers encrypted), and campaigns read them from there. Every night at 02:00 it also
 * fetches the certificates issued the day before. Both automatic syncs run only while a user has turned on "Automatic
 * sync" (off by default). A permitted user can also
 * sync only some states, or only the certificates issued in some dates ("Sync by date", by default since the last full
 * sync; it adds and updates candidates but never marks anyone not seen). This page shows what is stored per state and when each state was last synced, the last runs
 * and their counts, and anything still to set up. Counts only: no names or numbers are shown.
 */
@Component({
  selector: 'app-candidate-sync-page',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, PortalNav],
  templateUrl: './candidate-sync-page.html',
  styleUrl: './candidate-sync-page.scss',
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
  protected readonly active = computed(() => this.activeRun() !== null);

  /** The running sync, or else the waiting one. */
  protected readonly activeRun = computed(() => {
    const runs = this.status()?.runs ?? [];
    return runs.find((r) => r.status === 'Running') ?? runs.find((r) => r.status === 'Queued') ?? null;
  });

  protected readonly lastSuccess = computed(() => (this.status()?.runs ?? []).find((r) => r.status === 'Succeeded') ?? null);

  // --- The calculations ------------------------------------------------------
  // Worked out here from the counts each sync saves with its run, so they cost no extra call and no counting.

  /** Every scheme's candidates added up; a person in two schemes is in it twice. */
  private readonly schemeSum = computed(() => (this.status()?.perScheme ?? []).reduce((sum, p) => sum + p.candidates, 0));

  /** "SP and STT". */
  private readonly schemeNames = computed(() => (this.status()?.perScheme ?? []).map((p) => p.scheme).join(' and '));

  /** From the stored records to the total candidates. */
  protected readonly totalCalc = computed<CalcLine[]>(() => {
    const s = this.status();
    if (!s || s.rows === 0) return [];
    const lines: CalcLine[] = [
      { sign: '', label: 'Records stored', hint: 'One per candidate per batch', value: s.rows },
      { sign: '−', label: 'Extra batches', hint: 'Same person, same scheme, another batch', value: s.rows - this.schemeSum() },
    ];
    if (s.perScheme.length > 1) lines.push(this.inBothLine(s));
    lines.push({ sign: '=', label: 'Total candidates', value: s.candidates });
    return lines;
  });

  /** From each scheme's candidates to the total candidates; empty with a single scheme. */
  protected readonly schemeCalc = computed<CalcLine[]>(() => {
    const s = this.status();
    if (!s || s.perScheme.length < 2) return [];
    return [
      ...s.perScheme.map((p, i): CalcLine => ({
        sign: i === 0 ? '' : '+',
        label: `${p.scheme} candidates`,
        hint: p.notSeen > 0 ? `${p.notSeen.toLocaleString('en-US')} record(s) not seen in the last sync` : undefined,
        value: p.candidates,
      })),
      this.inBothLine(s),
      { sign: '=', label: 'Total candidates', value: s.candidates },
    ];
  });

  private inBothLine(s: NsdcSyncStatus): CalcLine {
    return {
      sign: '−',
      label: s.perScheme.length === 2 ? `In both ${this.schemeNames()}` : 'In more than one scheme',
      hint: 'Same person, so counted once',
      value: this.schemeSum() - s.candidates,
    };
  }

  /** What the last successful sync did with the records it received. */
  protected readonly syncCalcOpen = signal(false);
  protected readonly syncCalc = computed<CalcLine[]>(() => {
    const r = this.lastSuccess();
    if (!r) return [];
    const lines: CalcLine[] = [
      { sign: '', label: 'Added', hint: 'New records', value: r.inserted },
      { sign: '+', label: 'Updated', hint: 'Changed at NSDC', value: r.updated },
      { sign: '+', label: 'Unchanged', hint: 'Already stored, same as before', value: r.unchanged },
    ];
    if (r.duplicates > 0) lines.push({ sign: '+', label: 'Repeated', hint: 'Sent more than once by NSDC, ignored', value: r.duplicates });
    if (r.skipped > 0) lines.push({ sign: '+', label: 'Skipped', hint: 'No candidate ID', value: r.skipped });
    lines.push({ sign: '=', label: 'Received from NSDC', value: r.recordsReceived });
    return lines;
  });

  /** Every state's candidates added up, against the total; null while nothing is stored. */
  protected readonly stateTotal = computed(() => {
    const s = this.status();
    if (!s || s.candidates === 0) return null;
    const sum = s.perState.reduce((total, row) => total + row.candidates, 0);
    return { sum, repeated: sum - s.candidates, candidates: s.candidates };
  });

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

  /** The state whose row "Sync" link was just pressed, while its request is on its way. */
  protected readonly syncingState = signal<string | null>(null);

  /**
   * The "Sync" link of a row: syncs that one state at once. The result message sits at the top of the page,
   * far above the table, so the page scrolls up to it.
   */
  protected syncOne(state: string): void {
    if (this.starting() || this.active()) return;
    this.syncingState.set(state);
    this.start([state], undefined, null, null, () => {
      this.syncingState.set(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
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
    // While a sync is in progress, refresh every 10 seconds so its counts move; every 2 seconds while it is stopping.
    let tick = 0;
    this.timer = setInterval(() => {
      tick++;
      if (this.active() && (this.stopping() || tick % 5 === 0)) this.load(true);
    }, 2000);
    // The question opens with its safe answer (Cancel / Keep syncing) focused, so a stray Enter changes nothing.
    effect(() => this.safeAnswer()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) clearInterval(this.timer);
    });
  }

  protected refresh(): void {
    this.load();
  }

  // --- Questions before "Sync all states" and "Stop sync" -----------------------
  protected readonly asking = signal<'syncAll' | 'stop' | null>(null);
  private readonly safeAnswer = viewChild<ElementRef<HTMLButtonElement>>('safeAnswer');

  protected askSyncAll(): void {
    if (!this.starting() && !this.active()) this.asking.set('syncAll');
  }

  protected askStop(): void {
    if (this.activeRun() && !this.stopping()) this.asking.set('stop');
  }

  protected confirmed(): void {
    const what = this.asking();
    this.asking.set(null);
    if (what === 'syncAll' && !this.starting()) this.start([]);
    if (what === 'stop') this.stopSync();
  }

  /** The run "Stop sync" was pressed for, until the page has loaded its new state. */
  private readonly stopSent = signal<number | null>(null);
  protected readonly stopping = computed(() => {
    const run = this.activeRun();
    return run !== null && (run.stopping === true || this.stopSent() === run.id);
  });

  private stopSync(): void {
    const run = this.activeRun();
    if (!run || this.stopping()) return;
    this.stopSent.set(run.id);
    this.api.stop(run.id).subscribe({
      next: (res) => {
        this.flash(res.message || 'Stopping the sync.', false);
        this.load(true);
      },
      error: (err) => {
        this.stopSent.set(null);
        this.flash(err?.error?.message || 'Could not stop the sync.', true);
        this.load(true);
      },
    });
  }

  /**
   * done: only when the sync was queued. fromDate/toDate: certificate dates for a sync by date (null otherwise).
   * always: after the answer, whatever it was.
   */
  private start(
    states: string[],
    done?: () => void,
    fromDate: string | null = null,
    toDate: string | null = null,
    always?: () => void,
  ): void {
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
    if (r.trigger === 'Daily' && r.fromDate) {
      return `Daily (automatic): ${dayText(r.fromDate)} · all states`;
    }
    if (r.fromDate && r.toDate) {
      return `By date: ${dayText(r.fromDate)} – ${dayText(r.toDate)} · ${states || 'all states'}`;
    }
    if (states) return states;
    return r.trigger === 'Manual' ? 'Sync now (all states)' : 'Half-yearly full sync (all states)';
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
