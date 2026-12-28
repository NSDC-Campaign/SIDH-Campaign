import { Component, ElementRef, afterRenderEffect, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormChoices, FormFieldOptions } from '../../core/models/form-response.models';
import { HumanizePipe, humanizeKey } from '../../shared/pipes/humanize.pipe';
import { AnswerPipe, answerText } from './answer.pipe';

/** A field filter chosen in the picker. */
export interface PickedFilter {
  field: string;
  value: string;
}

/**
 * The "+ Add filter" button. Opens a small panel in two steps: pick one of the form's fields (searchable, fields
 * already filtered are left out), then pick one of its submitted values. A form can have dozens of fields, so they
 * live here rather than as a select box each on the page.
 */
@Component({
  selector: 'app-add-filter',
  imports: [HumanizePipe, AnswerPipe],
  templateUrl: './add-filter.html',
  styleUrl: './add-filter.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
})
export class AddFilter {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly fields = input<FormFieldOptions[]>([]);
  /** The form's wording for its choices; the stored value is still what gets picked. */
  readonly choices = input<FormChoices | undefined>();
  /** Fields that already have a filter. */
  readonly used = input<string[]>([]);
  readonly disabled = input<boolean>(false);

  readonly picked = output<PickedFilter>();

  protected readonly open = signal(false);
  protected readonly field = signal<FormFieldOptions | null>(null);
  protected readonly query = signal('');

  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  constructor() {
    // Each step starts with the cursor in its search box, so a field can be found by typing straight away.
    afterRenderEffect(() => {
      if (this.open()) {
        this.field();
        this.box()?.nativeElement.focus();
      }
    });
  }

  /** Fields still available, matched on the readable name or the raw key. */
  protected readonly fieldChoices = computed(() => {
    const used = new Set(this.used());
    const q = this.query().trim().toLowerCase();
    return this.fields()
      .filter((f) => !used.has(f.field) && f.values.length > 0)
      .filter((f) => !q || humanizeKey(f.field).toLowerCase().includes(q) || f.field.toLowerCase().includes(q));
  });

  protected readonly valueChoices = computed(() => {
    const q = this.query().trim().toLowerCase();
    const field = this.field();
    if (!field) return [];
    return q
      ? field.values.filter((v) => answerText(v, field.field, this.choices()).toLowerCase().includes(q) || v.toLowerCase().includes(q))
      : field.values;
  });

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.field.set(null);
      this.query.set('');
      this.open.set(true);
    }
  }

  protected close(): void {
    this.open.set(false);
  }

  protected chooseField(field: FormFieldOptions): void {
    this.field.set(field);
    this.query.set('');
  }

  protected back(): void {
    this.field.set(null);
    this.query.set('');
  }

  protected chooseValue(value: string): void {
    const field = this.field();
    if (!field) return;
    this.picked.emit({ field: field.field, value });
    this.close();
  }

  protected onDocumentClick(event: Event): void {
    // The path is taken at dispatch: a click on a field re-renders the list, so the target may be gone by now.
    if (this.open() && !event.composedPath().includes(this.host.nativeElement)) this.close();
  }
}
