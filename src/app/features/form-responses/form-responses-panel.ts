import { Component, afterNextRender, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { FormsAdminService } from '../../core/services/forms-admin.service';
import { FormResponsesService } from '../../core/services/form-responses.service';
import { StatesService } from '../../core/services/states.service';
import { StateOption } from '../../core/models/sms-template.models';
import { FormMetadata } from '../../core/models/admin-form.models';
import {
  FieldBreakdown,
  FormFieldOptions,
  FormResponseFilter,
  FormResponseQueryRequest,
  FormResponseRow,
  FormResponseSchema,
  FormResponseStats,
} from '../../core/models/form-response.models';
import { HumanizePipe } from '../../shared/pipes/humanize.pipe';
import { AnswerPipe, answerText } from './answer.pipe';
import { AddFilter, PickedFilter } from './add-filter';
import { AnswersPanel } from './answers-panel';
import { share } from './share';
import { ExportButton } from '../../shared/export-button/export-button';
import { HelpTip } from '../../shared/help-tip/help-tip';
import { DonutChart } from '../../shared/charts/donut-chart/donut-chart';
import { deviceIcon, devicePoints } from '../../shared/charts/device-groups';

/**
 * Browse stored form submissions with dynamic, per-form filters. Embedded as the
 * "Responses" tab of the Forms page (no page chrome of its own).
 *
 * Because each form can carry different inputs, the columns and the filter
 * controls are generated at runtime from the form's response schema (the
 * distinct submitted fields and their values). No candidate PII is stored —
 * rows are keyed by the candidate's ReferenceId; any personal detail shown
 * here is only what the candidate themselves submitted into the form.
 */
@Component({
  selector: 'app-form-responses-panel',
  imports: [FormsModule, DatePipe, DecimalPipe, HumanizePipe, AnswerPipe, AddFilter, AnswersPanel, DonutChart, HelpTip, ExportButton],
  templateUrl: './form-responses-panel.html',
  styleUrl: './form-responses-panel.scss',
})
export class FormResponsesPanel {
  private readonly formsApi = inject(FormsAdminService);
  private readonly api = inject(FormResponsesService);
  private readonly statesApi = inject(StatesService);

  /** State options for the filter — the id is the value, the name is only the label. */
  protected readonly stateOptions = signal<StateOption[]>([]);

  protected readonly forms = signal<FormMetadata[]>([]);
  protected readonly selectedFormId = signal<number | null>(null);
  protected readonly schema = signal<FormResponseSchema | null>(null);
  protected readonly rows = signal<FormResponseRow[]>([]);
  protected readonly stats = signal<FormResponseStats | null>(null);

  protected readonly loadingForms = signal(true);
  /** The chosen form's questions are on their way; the rest of the page needs them first. */
  protected readonly loadingSchema = signal(false);
  protected readonly loading = signal(false);
  /** The figures and the breakdown load beside the list, and can take longer. */
  protected readonly loadingStats = signal(false);
  protected readonly statsFailed = signal(false);
  protected readonly error = signal<string | null>(null);

  // Dynamic filter state: field name → selected value ('' = any).
  protected readonly filterValues = signal<Record<string, string>>({});
  protected search = '';
  /** '' = all, 'Candidate' or 'Agent' — who filled the form. */
  protected submittedBy = '';
  /** '' = all states; otherwise a States.StateId as string (from the select). */
  protected stateId = '';
  /**
   * How the interaction ended: 'All', 'Completed', or a closing code such as
   * 'TrainingNotConfirmed'. Defaults to All so a form that ended early is never
   * silently missing from the list — the Outcome column says what happened.
   */
  protected disposition = 'All';
  protected readonly dispositionOptions = [
    { value: 'All', label: 'Any outcome' },
    { value: 'Completed', label: 'Completed' },
    { value: 'WrongContact', label: 'Wrong contact' },
    { value: 'TrainingNotConfirmed', label: 'Training not confirmed' },
  ];

  // Paging.
  protected readonly page = signal(1);
  protected readonly pageSize = 20;
  protected readonly totalCount = signal(0);
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));

  protected readonly fields = computed<FormFieldOptions[]>(() => this.schema()?.fields ?? []);
  /** The form's own wording for its choices, so a stored code such as "1" reads as the reason it stands for. */
  protected readonly choices = computed(() => this.schema()?.choices);
  protected readonly columns = computed<string[]>(() => this.fields().map((f) => f.field));
  /** Questions with at least one answer: the only ones a filter can be set on. */
  protected readonly answeredFields = computed(() => this.fields().filter((f) => f.values.length > 0).length);
  protected readonly completionPct = computed(() => (this.stats()?.completionRate ?? 0) * 100);
  /** One decimal, as most campaigns are at a few percent; a tiny share is not shown as nothing. */
  protected readonly completionText = computed(() => {
    const pct = this.completionPct();
    return pct > 0 && pct < 0.1 ? '<0.1%' : `${Math.round(pct * 10) / 10}%`;
  });
  /** "4,000 + 2,439": the early endings, largest first, as listed on the card. */
  protected readonly closedSum = computed(() =>
    (this.stats()?.closedByDisposition ?? []).map((c) => c.count.toLocaleString('en-US')).join(' + '),
  );
  /** Whether the figures on screen were asked for with a filter (the filter bar can already be ahead of them). */
  protected readonly statsFiltered = computed(() => {
    const r = this.statsRequest();
    return !!(r.filters?.length || r.search || r.submittedBy || r.stateId != null || (r.disposition && r.disposition !== 'All'));
  });

  protected readonly deviceIcon = deviceIcon;

  /** Device used: link opens (campaign and date filters) and forms the candidates filled (all filters). */
  protected readonly openedByDevice = computed(() =>
    devicePoints(this.stats()?.openedByDevice?.map((d) => ({ label: d.value, value: d.count }))),
  );
  protected readonly filledByDevice = computed(() =>
    devicePoints(this.stats()?.submittedByDevice?.map((d) => ({ label: d.value, value: d.count }))),
  );

  /** The per-field filters in force, in the order they were added; shown as chips. */
  protected readonly activeFilters = computed<FormResponseFilter[]>(() =>
    Object.entries(this.filterValues())
      .filter(([, v]) => v !== '' && v != null)
      .map(([field, value]) => ({ field, value })),
  );
  protected readonly usedFields = computed(() => this.activeFilters().map((f) => f.field));

  /** Responses list or the per-field breakdown; both follow the same filters. */
  protected readonly view = signal<'responses' | 'breakdown'>('responses');

  /** Questions answered from a list, and questions the candidate types: shown in separate sections. */
  protected readonly choiceQuestions = computed(() => this.stats()?.fields?.filter((f) => !f.typed) ?? []);
  protected readonly typedQuestions = computed(() => this.stats()?.fields?.filter((f) => f.typed) ?? []);
  /** The typed question whose answers are all open in the side panel. */
  protected readonly seeAll = signal<FieldBreakdown | null>(null);
  /** The filters the figures on screen were asked for with; the side panel uses the same ones. */
  protected readonly statsRequest = signal<FormResponseQueryRequest>({ page: 1, pageSize: 20 });
  /** The filters the list on screen was loaded with; the Excel file uses the same ones. */
  private readonly listRequest = signal<FormResponseQueryRequest>({ page: 1, pageSize: 20 });
  protected readonly exportRequest = () => this.api.exportExcel(this.selectedFormId()!, this.listRequest());
  protected readonly share = share;

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  /** Requests for the chosen form; dropped when another form is chosen, so a late answer cannot show under it. */
  private requests = new Subscription();

  /** Whether any per-field filter or search is currently active (method, since `search` isn't a signal). */
  protected filtersActive(): boolean {
    return this.activeFilters().length > 0 || this.search.trim().length > 0 || this.submittedBy !== '' || this.stateId !== '' || this.disposition !== 'All';
  }

  /** Short label for a row's outcome badge. */
  protected dispositionLabel(code: string | null | undefined): string {
    return this.dispositionOptions.find((o) => o.value === (code || 'Completed'))?.label ?? (code ?? 'Completed');
  }

  constructor() {
    afterNextRender(() => {
      this.loadForms();
      this.statesApi.getStates().subscribe({ next: (r) => this.stateOptions.set(r.data ?? []) });
    });
  }

  private loadForms(): void {
    this.loadingForms.set(true);
    this.formsApi.getForms().subscribe({
      next: (r) => {
        this.forms.set(r.data ?? []);
        this.loadingForms.set(false);
      },
      error: () => {
        this.error.set('Could not load forms.');
        this.loadingForms.set(false);
      },
    });
  }

  protected onFormChange(value: string): void {
    const formId = value ? Number(value) : null;
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.loadingSchema.set(false);
    this.loading.set(false);
    this.loadingStats.set(false);
    this.error.set(null);
    this.selectedFormId.set(formId);
    this.schema.set(null);
    this.rows.set([]);
    this.stats.set(null);
    clearTimeout(this.searchTimer);
    this.view.set('responses');
    this.filterValues.set({});
    this.search = '';
    this.submittedBy = '';
    this.stateId = '';
    this.disposition = 'All';
    this.page.set(1);
    this.totalCount.set(0);
    if (formId == null) return;
    this.loadSchema(formId);
  }

  protected loadSchema(formId: number): void {
    this.loadingSchema.set(true);
    this.error.set(null);
    this.requests.add(this.api.getSchema(formId).subscribe({
      next: (r) => {
        this.schema.set(r.data ?? null);
        this.loadingSchema.set(false);
        this.runQuery();
      },
      error: () => {
        this.error.set('Could not load the responses of this form.');
        this.loadingSchema.set(false);
      },
    }));
  }

  protected addFilter(picked: PickedFilter): void {
    this.filterValues.update((prev) => ({ ...prev, [picked.field]: picked.value }));
    this.applyFilters();
  }

  protected removeFilter(field: string): void {
    this.filterValues.update(({ [field]: _removed, ...rest }) => rest);
    this.applyFilters();
  }

  /** The quick selects (outcome, state, submitted by) apply as soon as they change. */
  protected setQuick(name: 'submittedBy' | 'stateId' | 'disposition', value: string): void {
    this[name] = value;
    this.applyFilters();
  }

  /** Search applies once typing pauses, or straight away on Enter. */
  protected onSearch(value: string, immediate = false): void {
    this.search = value;
    clearTimeout(this.searchTimer);
    if (immediate) {
      this.applyFilters();
    } else {
      this.searchTimer = setTimeout(() => this.applyFilters(), 400);
    }
  }

  protected applyFilters(): void {
    this.page.set(1);
    this.runQuery();
  }

  protected resetFilters(): void {
    clearTimeout(this.searchTimer);
    this.filterValues.set({});
    this.search = '';
    this.submittedBy = '';
    this.stateId = '';
    this.disposition = 'All';
    this.page.set(1);
    this.runQuery();
  }

  protected goToPage(next: number): void {
    if (next < 1 || next > this.totalPages()) return;
    this.page.set(next);
    this.runQuery();
  }

  private runQuery(): void {
    const formId = this.selectedFormId();
    if (formId == null) return;

    const filters = this.activeFilters();

    const request = {
      filters,
      search: this.search.trim() || null,
      submittedBy: this.submittedBy || null,
      stateId: this.stateId ? Number(this.stateId) : null,
      // The server lists Completed only unless told otherwise; 'All' opts in to
      // early-ended interactions too.
      disposition: this.disposition,
      page: this.page(),
      pageSize: this.pageSize,
    };

    this.loading.set(true);
    this.error.set(null);
    this.requests.add(this.api.query(formId, request).subscribe({
      next: (r) => {
        this.listRequest.set(request);
        this.rows.set(r.data?.items ?? []);
        this.totalCount.set(r.data?.totalCount ?? 0);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load responses.');
        this.loading.set(false);
      },
    }));

    // Completion dashboard runs alongside the list and reflects the same filters.
    this.loadingStats.set(true);
    this.statsFailed.set(false);
    this.requests.add(this.api.stats(formId, { ...request, page: 1 }).subscribe({
      next: (r) => {
        this.statsRequest.set(request);
        this.stats.set(r.data ?? null);
        this.loadingStats.set(false);
      },
      error: () => {
        this.stats.set(null);
        this.statsFailed.set(true);
        this.loadingStats.set(false);
      },
    }));
  }

  /** Bar width (%) for a value's share of the largest bar in its field. */
  protected barWidth(count: number, values: { count: number }[]): number {
    const max = values.reduce((m, v) => Math.max(m, v.count), 0);
    return max > 0 ? Math.round((count / max) * 100) : 0;
  }

  /** Answers to a typed question beyond the ones listed on the page. */
  protected otherAnswers(question: FieldBreakdown): number {
    return question.answers - question.values.reduce((sum, v) => sum + v.count, 0);
  }

  protected cellValue(row: FormResponseRow, field: string): string {
    const v = row.values[field];
    return v == null || v === '' ? '—' : answerText(v, field, this.choices());
  }
}
