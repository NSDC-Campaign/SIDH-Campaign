import { Component, ElementRef, OnDestroy, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { FormResponsesService } from '../../core/services/form-responses.service';
import { FieldBreakdown, FieldValueCount, FormResponseQueryRequest } from '../../core/models/form-response.models';
import { HumanizePipe } from '../../shared/pipes/humanize.pipe';
import { share } from './share';

/**
 * "See all" for a question the candidate types: a side panel with its own scroll listing every different answer, most
 * common first. The answers come from the server a page at a time, for the same filters as the page behind it.
 */
@Component({
  selector: 'app-answers-panel',
  imports: [DecimalPipe, HumanizePipe],
  templateUrl: './answers-panel.html',
  styleUrl: './answers-panel.scss',
})
export class AnswersPanel implements OnDestroy {
  private readonly api = inject(FormResponsesService);

  readonly formId = input.required<number>();
  readonly question = input.required<FieldBreakdown>();
  /** The filters in force on the page. */
  readonly request = input.required<FormResponseQueryRequest>();
  readonly closed = output<void>();

  protected readonly items = signal<FieldValueCount[]>([]);
  protected readonly total = signal(0);
  protected readonly find = signal('');
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);

  protected readonly share = share;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private page = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Subscription | undefined;

  constructor() {
    afterNextRender(() => {
      // A modal <dialog> keeps the keyboard inside it, closes on Escape and gives focus back to "See all".
      this.dialog().nativeElement.showModal();
      this.load(1);
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.pending?.unsubscribe();
  }

  /** Searches once typing pauses, or straight away on Enter. */
  protected onFind(value: string, immediate = false): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => {
        if (value.trim() === this.find()) return;
        this.find.set(value.trim());
        this.load(1);
      },
      immediate ? 0 : 300,
    );
  }

  protected more(): void {
    this.load(this.page + 1);
  }

  protected retry(): void {
    this.load(this.items().length ? this.page + 1 : 1);
  }

  /** The dialog fills only its own box, so a click that lands on the element itself is on the backdrop. */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  /** Closing gives focus back at once, but its event comes later; the page is told now so "See all" works straight away. */
  protected close(): void {
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  private load(page: number): void {
    this.pending?.unsubscribe();
    if (page === 1) this.items.set([]);
    this.loading.set(true);
    this.failed.set(false);
    const request = { ...this.request(), field: this.question().field, find: this.find() || null, page, pageSize: 100 };
    this.pending = this.api.answers(this.formId(), request).subscribe({
      next: (r) => {
        this.page = page;
        this.items.update((shown) => [...shown, ...(r.data?.items ?? [])]);
        this.total.set(r.data?.totalCount ?? 0);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
