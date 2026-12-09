import { ChartPoint } from '../../core/models/dashboard.models';

/** Device groups as the API names them (Helpers/DeviceGroup.cs), in display order. */
export const DEVICE_GROUPS = ['Android', 'iPhone / iPad', 'Keypad phone', 'Computer', 'Unknown'] as const;

/**
 * Every device group in a fixed order, zero where the API sent none, so a group keeps the same colour in every
 * "device used" donut. Returns an empty list when there is nothing at all, so the chart shows its empty state.
 */
export function devicePoints(points: { label: string; value: number }[] | null | undefined): ChartPoint[] {
  const byLabel = new Map((points ?? []).map((p) => [p.label, p.value]));
  const total = [...byLabel.values()].reduce((sum, v) => sum + v, 0);
  return total > 0 ? DEVICE_GROUPS.map((label) => ({ label, value: byLabel.get(label) ?? 0 })) : [];
}

/** Bootstrap icon for a device group, or for "Agent" (a form an agent filled in on a call). */
export function deviceIcon(device: string | null | undefined): string {
  switch (device) {
    case 'Android': return 'bi-android2';
    case 'iPhone / iPad': return 'bi-apple';
    case 'Keypad phone': return 'bi-phone';
    case 'Computer': return 'bi-laptop';
    case 'Agent': return 'bi-headset';
    default: return 'bi-question-circle';
  }
}
