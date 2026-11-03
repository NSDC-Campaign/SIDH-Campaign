import { Component, computed, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';
import { CHART_PALETTE, withAlpha } from '../chart-palette';

/** One wedge. `id` makes the wedge clickable (e.g. a campaign id); a wedge without one is not. */
export interface PolarPoint {
  label: string;
  value: number;
  id?: number | null;
}

interface Slice {
  label: string;
  value: number;
  id: number | null;
  color: string;
}

const HIGHLIGHT = '#3874ff';
const MUTED = '#94a3b8';

/**
 * Chart.js polar area with its own HTML legend. Chart.js's built-in legend sits
 * in the fixed chart box and, past a dozen entries, wraps into a column that is
 * cut off; it also runs out of distinct colours. So the chart draws only the
 * largest `maxSlices` points, the legend is a plain list that truncates long
 * names and shows each count, and the remainder is one "+ N more" line under
 * it. The remainder is not drawn as a wedge: summed, it would usually outsize
 * every real wedge and squash them.
 *
 * With `highlightId` set, that point is kept even if small and drawn in the
 * accent colour while the rest are grey (a "this one vs the others" view).
 */
@Component({
  selector: 'app-polar-chart',
  imports: [DecimalPipe, BaseChartDirective],
  templateUrl: './polar-chart.html',
  styleUrl: './polar-chart.scss',
})
export class PolarChart {
  readonly points = input<PolarPoint[]>([]);
  /** Wedges drawn; one per palette colour by default, so no two look alike. */
  readonly maxSlices = input<number>(CHART_PALETTE.length);
  readonly highlightId = input<number | null>(null);
  /** Word used in the remainder line: "+ 5 more campaigns". */
  readonly otherNoun = input<string>('items');
  readonly emptyText = input<string>('No data available');
  /** Wedges and legend rows with an id act as buttons and emit sliceClick. */
  readonly clickable = input<boolean>(false);

  /** Emits the id of a clicked wedge or legend row. */
  readonly sliceClick = output<number>();

  private readonly split = computed(() => {
    const highlight = this.highlightId();
    const sorted = [...this.points()].filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
    const max = Math.max(1, this.maxSlices());

    let kept = sorted.slice(0, max);
    let rest = sorted.slice(max);
    const pinned = highlight === null ? -1 : rest.findIndex((p) => p.id === highlight);
    if (pinned >= 0) {
      // Swap the highlighted point in for the smallest kept one.
      rest = [...rest.slice(0, pinned), kept[kept.length - 1], ...rest.slice(pinned + 1)];
      kept = [...kept.slice(0, -1), sorted[max + pinned]];
    }

    const colour = (p: PolarPoint, i: number) =>
      highlight === null ? CHART_PALETTE[i % CHART_PALETTE.length] : p.id === highlight ? HIGHLIGHT : MUTED;

    return {
      slices: kept.map<Slice>((p, i) => ({ label: p.label, value: p.value, id: p.id ?? null, color: colour(p, i) })),
      rest: rest.length > 0 ? { count: rest.length, value: rest.reduce((sum, p) => sum + p.value, 0) } : null,
    };
  });

  protected readonly slices = computed(() => this.split().slices);
  protected readonly rest = computed(() => this.split().rest);

  protected readonly data = computed<ChartConfiguration<'polarArea'>['data']>(() => {
    const slices = this.slices();
    return {
      labels: slices.map((s) => s.label),
      datasets: [{
        data: slices.map((s) => s.value),
        backgroundColor: slices.map((s) => withAlpha(s.color, this.highlightId() === null || s.id === this.highlightId() ? 0.75 : 0.35)),
        borderColor: slices.map((s) => s.color),
        borderWidth: 1,
      }],
    };
  });

  protected readonly options: ChartConfiguration<'polarArea'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    // Tick labels sit straight on the chart: the default white label boxes would show in dark mode.
    scales: { r: { ticks: { backdropColor: 'transparent' } } },
    onClick: (_event, elements) => {
      const index = elements[0]?.index;
      if (index !== undefined) this.open(this.slices()[index]);
    },
    onHover: (event, elements) => {
      const target = event.native?.target as HTMLElement | undefined;
      if (target) target.style.cursor = elements.length && this.canOpen(this.slices()[elements[0].index]) ? 'pointer' : 'default';
    },
  };

  protected canOpen(slice: Slice | undefined): slice is Slice & { id: number } {
    return this.clickable() && slice?.id != null;
  }

  protected open(slice: Slice | undefined): void {
    if (this.canOpen(slice)) this.sliceClick.emit(slice.id);
  }
}
