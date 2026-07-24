import { Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ChartPoint } from '../../../core/models/dashboard.models';
import { CHART_PALETTE } from '../chart-palette';

interface Bar {
  label: string;
  value: number;
  widthPercent: number;
  color: string;
}

/** Horizontal bar list, each bar scaled to the largest value. */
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
}
