import { Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

/** A compact KPI tile: icon, big value, label, and an optional hint line. */
@Component({
  selector: 'app-stat-card',
  imports: [DecimalPipe],
  templateUrl: './stat-card.html',
  styleUrl: './stat-card.scss',
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly icon = input<string>('bi-bar-chart');
  readonly accent = input<string>('#2563eb');
  readonly hint = input<string>('');
  /** Appended after the value, e.g. "%". */
  readonly suffix = input<string>('');
}
