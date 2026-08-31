import { Pipe, PipeTransform } from '@angular/core';

/**
 * Renders a phone number for display. Null/empty → "—".
 *
 * Masking is now done SERVER-SIDE before the number ever reaches the browser —
 * the security assessment found that masking here alone was decoration, because
 * the response behind it still carried the number in full. The API returns
 * "******8891", and this pipe passes an already-masked value straight through.
 *
 * The local masking below is kept only as a safety net for any value that
 * somehow arrives unmasked; it should never fire against the current API.
 */
@Pipe({ name: 'maskPhone' })
export class MaskPhonePipe implements PipeTransform {
  transform(value: string | null | undefined, visible = 2): string {
    if (value == null) return '—';
    const s = String(value).trim();
    if (s === '') return '—';

    // Already masked upstream — masking again would erase the last digits the
    // server deliberately left visible.
    if (s.includes('*')) return s;

    if (s.length <= visible) return s;
    return s.slice(0, visible) + '*'.repeat(s.length - visible);
  }
}
