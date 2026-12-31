import { Pipe, PipeTransform } from '@angular/core';

/**
 * Turns a form's field key into words: "ActivelySeekingEmployment" → "Actively seeking employment",
 * "IVRConsent" → "IVR consent", "wage_income_band" → "Wage income band". Acronyms keep their capitals.
 * The Excel download words them the same way (FieldWords.cs in the API): change both together.
 */
export function humanizeKey(key: string | null | undefined): string {
  if (!key) return '';
  const words = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .split(/\s+/);
  return words
    .map((w, i) => (/^[A-Z0-9]{2,}$/.test(w) ? w : i === 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join(' ');
}

/**
 * A submitted value for display. Only joined-up words such as "YesDirectly" or "SelfEmployment" are split; anything
 * else (free text, numbers, codes like "Band5") is shown exactly as submitted.
 */
export function humanizeValue(value: string | null | undefined): string {
  if (value == null) return '';
  return /^([A-Z][a-z]+){2,}$/.test(value) ? humanizeKey(value) : value;
}

/** `{{ field | humanize }}` for a field key, `{{ value | humanize: 'value' }}` for a submitted value. */
@Pipe({ name: 'humanize' })
export class HumanizePipe implements PipeTransform {
  transform(text: string | null | undefined, kind: 'key' | 'value' = 'key'): string {
    return kind === 'value' ? humanizeValue(text) : humanizeKey(text);
  }
}
