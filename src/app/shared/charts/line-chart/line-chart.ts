import { Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ChartPoint } from '../../../core/models/dashboard.models';

/** Dependency-free SVG area + line spark chart for daily trend series.
    viewBox is fixed and stretched with preserveAspectRatio="none". */
@Component({
  selector: 'app-line-chart',
  imports: [DecimalPipe],
  templateUrl: './line-chart.html',
  styleUrl: './line-chart.scss',
})
export class LineChart {
  readonly points = input<ChartPoint[]>([]);
  readonly color = input<string>('#2563eb');

  private readonly width = 100;
  private readonly height = 40;
  private readonly pad = 3;

  /** Unique per instance so multiple charts' gradients don't collide. */
  protected readonly gradientId = `line-grad-${Math.round(this.width * this.height * this.pad)}-${LineChart.nextId()}`;

  private static counter = 0;
  private static nextId(): number {
    return ++LineChart.counter;
  }

  protected readonly hasData = computed(() => this.points().some((p) => p.value > 0));

  protected readonly maxValue = computed(() =>
    this.points().reduce((m, p) => Math.max(m, p.value), 0),
  );

  private readonly coords = computed(() => {
    const values = this.points();
    const n = values.length;
    const max = this.maxValue();
    const usableH = this.height - this.pad * 2;
    return values.map((point, i) => {
      const x = n <= 1 ? this.width / 2 : (i / (n - 1)) * this.width;
      const y = max > 0 ? this.height - this.pad - (point.value / max) * usableH : this.height - this.pad;
      return { x, y };
    });
  });

  protected readonly linePath = computed(() => {
    const pts = this.coords();
    if (pts.length === 0) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  });

  protected readonly areaPath = computed(() => {
    const pts = this.coords();
    if (pts.length === 0) return '';
    const first = pts[0];
    const last = pts[pts.length - 1];
    return `${this.linePath()} L${last.x.toFixed(2)},${this.height} L${first.x.toFixed(2)},${this.height} Z`;
  });

  protected readonly firstLabel = computed(() => this.points()[0]?.label ?? '');
  protected readonly lastLabel = computed(() => this.points().at(-1)?.label ?? '');
}
