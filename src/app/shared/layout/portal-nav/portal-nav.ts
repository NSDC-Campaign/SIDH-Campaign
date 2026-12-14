import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth.service';
import { AccessService } from '../../../core/services/access.service';
import { ThemeService } from '../../../core/services/theme.service';

type MenuName = 'privacy' | 'user';

/**
 * The portal's top bar: logo, the main menu (with the Privacy group as a dropdown), the light/dark switch and the
 * user menu. Below the lg breakpoint the main menu folds behind a menu button.
 *
 * Dropdowns are driven by signals rather than Bootstrap's JavaScript so they close reliably on navigation.
 */
@Component({
  selector: 'app-portal-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './portal-nav.html',
  styleUrl: './portal-nav.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeAll()',
  },
})
export class PortalNav {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly access = inject(AccessService);
  protected readonly theme = inject(ThemeService);

  protected readonly user = this.auth.currentUser;

  protected readonly openMenu = signal<MenuName | null>(null);
  protected readonly mobileOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => {
        this.closeAll();
        return e.urlAfterRedirects;
      }),
    ),
    { initialValue: this.router.url },
  );

  /** The Privacy toggle is highlighted while one of its pages is open. */
  protected readonly privacyActive = computed(() =>
    ['/do-not-contact', '/numbers-to-fix', '/contact-history', '/candidate-sync'].some((p) => this.url().startsWith(p)),
  );

  protected readonly displayName = computed(() => {
    const u = this.user();
    return u?.fullName?.trim() || u?.userName || 'Signed in';
  });

  protected readonly initials = computed(() => {
    // Words only, so a name like "Ankit Kumar (admin)" gives "AK", not "A(".
    const parts = this.displayName()
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
      .filter(Boolean);
    const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2) ?? '?';
    return letters.toUpperCase();
  });

  protected readonly roleLabel = computed(() => (this.user()?.roles ?? []).join(', '));

  protected toggle(menu: MenuName, event: Event): void {
    event.stopPropagation();
    this.openMenu.set(this.openMenu() === menu ? null : menu);
  }

  protected closeAll(): void {
    this.openMenu.set(null);
    this.mobileOpen.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.closeAll();
  }

  protected logout(): void {
    this.closeAll();
    this.auth.logout();
  }
}
