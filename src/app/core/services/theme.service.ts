import { DOCUMENT, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Chart } from 'chart.js';

export type Theme = 'light' | 'dark';

/** Kept in step with public/theme-init.js, which applies the choice before Angular starts. */
const THEME_KEY = 'sidh.theme';

/**
 * Light or dark mode for the portal. Bootstrap 5.3 switches its own colours from the
 * data-bs-theme attribute on <html>; styles.scss switches the app's tokens from the same attribute.
 *
 * Light is the default and the operating-system setting is not followed: candidates open the public
 * form on their phones, and the form is designed and tested in light only. A user's choice is stored
 * in this browser only.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly theme = signal<Theme>(this.read());

  constructor() {
    this.applyChartColours();
  }

  toggle(): void {
    this.set(this.theme() === 'dark' ? 'light' : 'dark');
  }

  set(theme: Theme): void {
    this.theme.set(theme);
    this.document.documentElement.setAttribute('data-bs-theme', theme);
    this.applyChartColours();
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  }

  private read(): Theme {
    if (!this.isBrowser) return 'light';
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  /** Chart.js draws on a canvas and cannot read CSS variables, so its text and grid colours are copied across. */
  private applyChartColours(): void {
    if (!this.isBrowser) return;
    const css = getComputedStyle(this.document.documentElement);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;

    Chart.defaults.font.family = token('--phx-font', 'system-ui, sans-serif');
    Chart.defaults.color = token('--phx-muted', '#6e7891');
    Chart.defaults.borderColor = token('--phx-border', '#e3e6ed');
    const radial = Chart.defaults.scales['radialLinear'] as { ticks?: { backdropColor?: string } } | undefined;
    if (radial?.ticks) radial.ticks.backdropColor = 'transparent';

    for (const chart of Object.values(Chart.instances)) chart.update();
  }
}
