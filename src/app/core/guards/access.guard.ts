import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AccessPolicy } from '../models/auth.models';
import { AccessService } from '../services/access.service';

/**
 * Sends a signed-in user who may not use a section to a page that says so, instead of letting
 * the page load and fail on its first request. Use after authGuard. The API is what actually
 * refuses; this is the polite version.
 */
export const requireAccess =
  (policy: AccessPolicy): CanActivateFn =>
  async () => {
    const access = inject(AccessService);
    const router = inject(Router);

    await access.ensureLoaded();
    return access.can(policy) ? true : router.createUrlTree(['/no-access']);
  };
