import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { AccessService } from '../../core/services/access.service';

/** Shown when a signed-in user opens a section their role is not allowed to use. */
@Component({
  selector: 'app-no-access-page',
  imports: [RouterLink, PortalNav],
  template: `
    <app-portal-nav />
    <div class="container py-5" style="max-width: 640px">
      <div class="text-center">
        <i class="bi bi-lock text-secondary" style="font-size: 3rem"></i>
        <h1 class="h4 fw-semibold mt-3">You do not have access to this section</h1>
        <p class="text-muted">
          Your role is not allowed to use this part of SIDH. If you think it should be, ask an
          administrator to review your role.
        </p>
        <div class="d-flex flex-wrap justify-content-center gap-2 mt-4">
          @if (access.can('Reporting')) {
            <a routerLink="/dashboard" class="btn btn-primary">Go to Dashboard</a>
            <a routerLink="/forms" class="btn btn-outline-secondary">Go to Forms</a>
          }
        </div>
      </div>
    </div>
  `,
})
export class NoAccessPage {
  protected readonly access = inject(AccessService);
}
