import { Component, afterNextRender, computed, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ChartPoint } from '../../../core/models/dashboard.models';
import { CHART_PALETTE } from '../chart-palette';

interface Bar {
  label: string;
  value: number;
  widthPercent: number;
  color: string;
}

/**
 * Horizontal bar list, each bar scaled to the largest value. Bars grow in with
 * a stagger on first render and highlight on hover. When `clickable` is set,
 * clicking a bar emits its point (e.g. a state bar driving the page filter) and
 * `activeLabel` marks the currently selected bar.
 */
@Component({
  selector: 'app-bar-chart',
  imports: [DecimalPipe],
  templateUrl: './bar-chart.html',
  styleUrl: './bar-chart.scss',
})
export class BarChart {
  readonly points = input<ChartPoint[]>([]);
  /** Use a single accent colour for every bar instead of the palette. */
  readonly monochrome = input<boolean>(false);
  /** Bars act as buttons and emit barClick. */
  readonly clickable = input<boolean>(false);
  /** Label of the bar to render as selected (used with clickable). */
  readonly activeLabel = input<string | null>(null);

  readonly barClick = output<ChartPoint>();

  /** Flips after first client render so the grow-in transition can play. */
  protected readonly revealed = signal(false);
  protected readonly hovered = signal<number | null>(null);

  constructor() {
    afterNextRender(() => setTimeout(() => this.revealed.set(true), 30));
  }

  protected readonly bars = computed<Bar[]>(() => {
    const points = this.points();
    const max = points.reduce((m, p) => Math.max(m, p.value), 0);
    return points.map((point, index) => ({
      label: point.label,
      value: point.value,
      widthPercent: max > 0 ? Math.max(2, (point.value / max) * 100) : 0,
      color: this.monochrome() ? CHART_PALETTE[0] : CHART_PALETTE[index % CHART_PALETTE.length],
    }));
  });

  protected onBarClick(index: number): void {
    if (!this.clickable()) return;
    const point = this.points()[index];
    if (point) this.barClick.emit(point);
  }
}
