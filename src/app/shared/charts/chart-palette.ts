/** Shared categorical colour palette used across all dashboard charts. */
export const CHART_PALETTE: readonly string[] = [
  '#3874ff', // blue
  '#25b003', // green
  '#e5780b', // amber
  '#ec1f00', // red
  '#8b5cf6', // violet
  '#0097eb', // cyan
  '#ec4899', // pink
  '#64748b', // slate
];

/**
 * A '#rrggbb' colour as a translucent fill for Chart.js datasets. Chart.js's own automatic colours switch
 * off once the theme sets its default colours, so charts take their colours from the palette through this.
 */
export function withAlpha(hex: string, alpha = 0.75): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
