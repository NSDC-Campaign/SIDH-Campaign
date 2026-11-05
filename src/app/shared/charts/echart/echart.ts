import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, viewChild } from '@angular/core';
import * as echarts from 'echarts/core';
import { BarChart, FunnelChart, HeatmapChart, LineChart, MapChart, PieChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GeoComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';

// Only the chart types and parts the app uses, so the bundle stays small. This page is lazy-loaded, so none of it
// reaches the rest of the app.
echarts.use([
  BarChart,
  FunnelChart,
  HeatmapChart,
  LineChart,
  MapChart,
  PieChart,
  DataZoomComponent,
  GeoComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

/** What a click on a bar, slice or point reports. */
export interface EChartClick {
  name: string;
  seriesName?: string;
  dataIndex: number;
  value: unknown;
  data: unknown;
}

/**
 * One Apache ECharts chart. Give it a complete option object; a new object redraws the chart (so options can be
 * computed signals that follow the data and the light/dark theme). Resizes with its container.
 */
@Component({
  selector: 'app-echart',
  template: `<div #host class="echart-host" [style.height]="height()" role="img" [attr.aria-label]="label()"></div>`,
  styles: [':host { display: block; } .echart-host { width: 100%; }'],
})
export class EChart {
  readonly options = input.required<EChartsOption>();
  readonly height = input<string>('320px');
  /** Read out by screen readers in place of the canvas. */
  readonly label = input<string>('Chart');
  readonly chartClick = output<EChartClick>();

  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private chart: echarts.ECharts | null = null;
  private observer: ResizeObserver | null = null;

  constructor() {
    afterNextRender(() => {
      const element = this.host().nativeElement;
      this.chart = echarts.init(element, undefined, { renderer: 'canvas' });
      this.chart.on('click', (params) => {
        const p = params as unknown as EChartClick;
        this.chartClick.emit({ name: p.name, seriesName: p.seriesName, dataIndex: p.dataIndex, value: p.value, data: p.data });
      });
      this.chart.setOption(this.options(), { notMerge: true });
      this.observer = new ResizeObserver(() => this.chart?.resize());
      this.observer.observe(element);
    });

    effect(() => {
      const options = this.options();
      this.chart?.setOption(options, { notMerge: true });
    });

    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.chart?.dispose();
      this.chart = null;
    });
  }
}
