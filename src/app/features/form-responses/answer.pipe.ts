import { Pipe, PipeTransform } from '@angular/core';
import { FormChoices } from '../../core/models/form-response.models';
import { humanizeValue } from '../../shared/pipes/humanize.pipe';

/** An answer as the form words it, or as stored (made readable) when the form does not list it as a choice. */
export function answerText(value: string | null | undefined, field: string, choices: FormChoices | null | undefined): string {
  return (value != null && choices?.[field]?.[value]) || humanizeValue(value);
}

/** `{{ value | answer: field : choices }}` */
@Pipe({ name: 'answer' })
export class AnswerPipe implements PipeTransform {
  transform(value: string | null | undefined, field: string, choices: FormChoices | null | undefined): string {
    return answerText(value, field, choices);
  }
}
