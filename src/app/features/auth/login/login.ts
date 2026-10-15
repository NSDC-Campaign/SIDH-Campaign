import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  /**
   * True when the interceptor sent the user here because their session expired
   * mid-task, rather than them navigating to sign in. Without saying so, being
   * thrown out of a half-finished page reads as a bug.
   */
  protected readonly sessionExpired = signal(
    this.route.snapshot.queryParamMap.get('expired') === '1',
  );

  protected readonly form = this.fb.nonNullable.group({
    userName: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  /** 'password' first; 'code' once the password was right and a one-time code is needed. */
  protected readonly step = signal<'password' | 'code'>('password');

  protected readonly codeForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  /** Back to the password step, discarding the pending challenge. */
  protected backToPassword(): void {
    this.auth.clearPendingMfa();
    this.codeForm.reset();
    this.errorMessage.set(null);
    this.step.set('password');
  }

  protected submitCode(): void {
    const pending = this.auth.pendingMfa();
    if (!pending) {
      this.backToPassword();
      return;
    }
    if (this.codeForm.invalid) {
      this.codeForm.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.auth.verifyMfa(pending.token, this.codeForm.getRawValue().code.trim()).subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.success && res.data?.accessToken) {
          this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard');
        } else {
          this.errorMessage.set(res.message || 'Invalid verification code.');
        }
      },
      error: (err) => {
        this.submitting.set(false);
        // The challenge lasts only a few minutes. A 401 on an otherwise well-formed code
        // may mean it ran out, in which case the user has to start again; the message
        // from the server says which.
        this.errorMessage.set(err?.error?.message || 'Unable to verify the code. Please try again.');
        this.codeForm.reset();
      },
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // Once they act, the expiry notice has served its purpose — leaving it up
    // alongside a real sign-in error would be two competing explanations.
    this.sessionExpired.set(false);
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.auth.login(this.form.getRawValue()).subscribe({
      next: (res) => {
        this.submitting.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        if (res.success && res.data?.mfaRequired) {
          // Password accepted, no session yet: ask for the one-time code.
          this.step.set('code');
        } else if (res.success && res.data?.mfaSetupRequired) {
          // The role requires two-step verification and none is set up: enrol first.
          this.router.navigate(['/mfa-setup'], returnUrl ? { queryParams: { returnUrl } } : {});
        } else if (res.success) {
          this.router.navigateByUrl(returnUrl ?? '/dashboard');
        } else {
          this.errorMessage.set(res.message || 'Invalid username or password.');
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(
          err?.error?.message || 'Unable to sign in. Please check your credentials and try again.',
        );
      },
    });
  }
}
