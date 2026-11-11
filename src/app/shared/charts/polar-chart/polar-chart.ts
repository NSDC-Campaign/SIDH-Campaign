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
  fill: string;
}

const HIGHLIGHT = '#3874ff';
const MUTED = '#94a3b8';

/**
 * Chart.js polar area showing every point, with the legend below it. The
 * legend is a plain list rather than Chart.js's own: the built-in one shares
 * the fixed chart box, so each extra entry shrinks the chart, and past a dozen
 * entries the chart all but disappears. The list grows the card instead,
 * scrolling once it is long, and shows each count.
 *
 * Colours: the palette first, then hues spread round the colour wheel, so no
 * two wedges match however many there are. With `highlightId` set, that point
 * is drawn in the accent colour and the rest grey ("this one vs the others").
 */
@Component({
  selector: 'app-polar-chart',
  imports: [DecimalPipe, BaseChartDirective],
  templateUrl: './polar-chart.html',
  styleUrl: './polar-chart.scss',
})
export class PolarChart {
  readonly points = input<PolarPoint[]>([]);
  readonly highlightId = input<number | null>(null);
  readonly emptyText = input<string>('No data available');
  /** Wedges and legend rows with an id act as buttons and emit sliceClick. */
  readonly clickable = input<boolean>(false);

  /** Emits the id of a clicked wedge or legend row. */
  readonly sliceClick = output<number>();

  protected readonly slices = computed<Slice[]>(() => {
    const highlight = this.highlightId();
    return [...this.points()]
      .filter((p) => p.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((p, i) => {
        const id = p.id ?? null;
        if (highlight !== null) {
          const mine = id === highlight;
          const color = mine ? HIGHLIGHT : MUTED;
          return { label: p.label, value: p.value, id, color, fill: withAlpha(color, mine ? 0.75 : 0.35) };
        }
        if (i < CHART_PALETTE.length) {
          const color = CHART_PALETTE[i];
          return { label: p.label, value: p.value, id, color, fill: withAlpha(color) };
        }
        // Golden-angle steps keep neighbouring extra hues far apart.
        const hue = Math.round((i * 137.508) % 360);
        return { label: p.label, value: p.value, id, color: `hsl(${hue} 62% 50%)`, fill: `hsl(${hue} 62% 50% / 0.75)` };
      });
  });

  protected readonly data = computed<ChartConfiguration<'polarArea'>['data']>(() => {
    const slices = this.slices();
    return {
      labels: slices.map((s) => s.label),
      datasets: [{
        data: slices.map((s) => s.value),
        backgroundColor: slices.map((s) => s.fill),
        borderColor: slices.map((s) => s.color),
        borderWidth: 1,
      }],
    };
  });

  protected readonly options: ChartConfiguration<'polarArea'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    // The legend is the list below the chart (see the class comment).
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
