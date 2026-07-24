import { Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ChartPoint } from '../../../core/models/dashboard.models';
import { CHART_PALETTE } from '../chart-palette';

interface DonutSegment {
  label: string;
  value: number;
  percent: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

/** Dependency-free SVG doughnut with an inline legend. Renders identically on
    the server and the client (no canvas, no randomness). */
@Component({
  selector: 'app-donut-chart',
  imports: [DecimalPipe],
  templateUrl: './donut-chart.html',
  styleUrl: './donut-chart.scss',
})
export class DonutChart {
  readonly points = input<ChartPoint[]>([]);

  protected readonly radius = 60;
  protected readonly circumference = 2 * Math.PI * this.radius;

  protected readonly total = computed(() =>
    this.points().reduce((sum, p) => sum + p.value, 0),
  );

  protected readonly segments = computed<DonutSegment[]>(() => {
    const total = this.total();
    let cumulative = 0;
    return this.points().map((point, index) => {
      const fraction = total > 0 ? point.value / total : 0;
      const dash = fraction * this.circumference;
      const segment: DonutSegment = {
        label: point.label,
        value: point.value,
        percent: total > 0 ? Math.round(fraction * 1000) / 10 : 0,
        color: CHART_PALETTE[index % CHART_PALETTE.length],
        dashArray: `${dash} ${this.circumference - dash}`,
        dashOffset: -cumulative,
      };
      cumulative += dash;
      return segment;
    });
  });
}
