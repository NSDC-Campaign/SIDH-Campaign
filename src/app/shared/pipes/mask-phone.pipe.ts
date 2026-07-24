import { Pipe, PipeTransform } from '@angular/core';

/**
 * Masks a phone number for display — keeps the first few digits and replaces the
 * rest with asterisks, e.g. "9812345678" → "98********". Null/empty → "—".
 */
@Pipe({ name: 'maskPhone' })
export class MaskPhonePipe implements PipeTransform {
  transform(value: string | null | undefined, visible = 2): string {
    if (value == null) return '—';
    const s = String(value).trim();
    if (s === '') return '—';
    if (s.length <= visible) return s;
    return s.slice(0, visible) + '*'.repeat(s.length - visible);
  }
}
