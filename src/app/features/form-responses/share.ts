/** A count as a whole percentage of a total, without rounding a few answers down to "0%" or most of them up to "100%". */
export function share(count: number, total: number): string {
  if (total <= 0 || count <= 0) return '0%';
  const percent = (count / total) * 100;
  if (percent < 1) return '<1%';
  if (percent > 99 && count < total) return '>99%';
  return `${Math.round(percent)}%`;
}
