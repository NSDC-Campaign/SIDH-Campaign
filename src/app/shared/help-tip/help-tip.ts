import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';

let nextId = 0;

/**
 * An "i" button with an explanation. Put it inside an element with the class "help-area" (position: relative):
 * the explanation opens while a mouse rests anywhere on that area, and also on a tap, click or keyboard focus of the
 * button, as phones have no hover. It closes on Escape, on a tap elsewhere, or when the mouse or focus leaves.
 */
@Component({
  selector: 'app-help-tip',
  template: `
    <button type="button" class="help-btn" [attr.aria-label]="'About ' + label()" [attr.aria-describedby]="id"
      [attr.aria-expanded]="open()" (click)="toggle()" (focus)="onFocus($event)" (blur)="close()">
      <i class="bi bi-info-circle" aria-hidden="true"></i>
    </button>
    <div class="help-pop" role="tooltip" [id]="id" [class.open]="open()" [style.left.px]="left()" [style.width.px]="width()">
      <ng-content />
    </div>
  `,
  styleUrl: './help-tip.scss',
})
export class HelpTip {
  /** What is explained, for screen readers: "Completion" gives "About Completion". */
  readonly label = input.required<string>();

  protected readonly id = `help-tip-${nextId++}`;
  protected readonly open = signal(false);
  protected readonly left = signal(0);
  protected readonly width = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private area: HTMLElement | null = null;
  /** Opened by a click or tap, so it stays when the mouse leaves. */
  private pinned = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const stop = new AbortController();
    inject(DestroyRef).onDestroy(() => {
      stop.abort();
      clearTimeout(this.timer);
    });

    afterNextRender(() => {
      this.area = this.host.closest<HTMLElement>('.help-area');
      const { signal } = stop;
      // A tap also reports entering the area; only a mouse can hover.
      this.area?.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.later(() => this.show(), 250), { signal });
      this.area?.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.later(() => this.pinned || this.close(), 150), { signal });
      document.addEventListener('pointerdown', (e) => !this.host.contains(e.target as Node) && this.close(), { signal });
      document.addEventListener('keydown', (e) => e.key === 'Escape' && this.close(), { signal });
    });
  }

  protected toggle(): void {
    if (this.pinned) {
      this.close();
    } else {
      this.show();
      this.pinned = true;
    }
  }

  /** Keyboard focus only: a click focuses the button too, and is handled by toggle(). */
  protected onFocus(event: FocusEvent): void {
    if ((event.target as HTMLElement).matches(':focus-visible')) this.show();
  }

  protected close(): void {
    clearTimeout(this.timer);
    this.pinned = false;
    this.open.set(false);
  }

  /** As wide as the area, within limits, and moved sideways when it would leave the screen. */
  private show(): void {
    clearTimeout(this.timer);
    if (!this.area) return;
    const margin = 8;
    const screen = document.documentElement.clientWidth;
    const rect = this.area.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 280), 380, screen - 2 * margin);
    this.width.set(width);
    this.left.set(Math.max(margin, Math.min(rect.left, screen - margin - width)) - rect.left);
    this.open.set(true);
  }

  private later(action: () => void, delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(action, delay);
  }
}
