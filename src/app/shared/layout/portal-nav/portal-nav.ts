import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/** Shared top navigation for the authenticated portal (Dashboard / SMS / WhatsApp). */
@Component({
  selector: 'app-portal-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './portal-nav.html',
  styleUrl: './portal-nav.scss',
})
export class PortalNav {
  private readonly auth = inject(AuthService);

  protected readonly user = this.auth.currentUser;

  protected logout(): void {
    this.auth.logout();
  }
}
