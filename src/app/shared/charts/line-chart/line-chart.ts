import { Component, afterNextRender, computed, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ChartPoint } from '../../../core/models/dashboard.models';

interface HoverPoint {
  index: number;
  label: string;
  value: number;
  /** Position as percentages of the chart box (the SVG is stretched, so HTML overlay markers use %). */
  xPct: number;
  yPct: number;
}

/**
 * Dependency-free SVG area + line chart for daily trend series. The line draws
 * itself in on first render; moving the pointer across the chart tracks the
 * nearest day and shows a marker + tooltip with its exact value.
 */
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

  /** Flips after first client render so the draw-in transition can play. */
  protected readonly revealed = signal(false);
  protected readonly hover = signal<HoverPoint | null>(null);

  constructor() {
    afterNextRender(() => setTimeout(() => this.revealed.set(true), 30));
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

  /** Tracks the day nearest to the pointer; the overlay positions by percentage. */
  protected onMove(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const n = this.points().length;
    if (n === 0 || rect.width === 0) return;

    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const index = n <= 1 ? 0 : Math.round(fraction * (n - 1));
    const point = this.points()[index];
    const coord = this.coords()[index];
    if (!point || !coord) return;

    this.hover.set({
      index,
      label: point.label,
      value: point.value,
      xPct: (coord.x / this.width) * 100,
      yPct: (coord.y / this.height) * 100,
    });
  }

  protected onLeave(): void {
    this.hover.set(null);
  }
}
