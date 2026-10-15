import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ApiResponse, MfaSetupConfirm, MfaSetupStart, MfaStatus } from '../../../core/models/auth.models';

/**
 * Two-step verification (authenticator app) for one account. Two ways in:
 *
 *  - during sign-in, when the user's role requires it and none is set up: the password
 *    was right, no session exists yet, and a short-lived challenge token (held in memory
 *    by AuthService) authorises each step. Finishing enrolment completes the sign-in.
 *  - from the navigation bar, by a user who is already signed in and wants to turn it on
 *    or off.
 *
 * Stages: loading -> (enrolled | start) -> confirm -> codes.
 */
type Stage = 'loading' | 'start' | 'confirm' | 'codes' | 'enrolled';

@Component({
  selector: 'app-mfa-setup',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './mfa-setup.html',
  styleUrl: './mfa-setup.scss',
})
export class MfaSetup {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** The sign-in waiting on enrolment, if that is how the user got here. */
  private readonly pending = this.auth.pendingMfa();
  protected readonly duringSignIn = this.pending?.mode === 'setup';

  protected readonly stage = signal<Stage>('loading');
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly infoMessage = signal<string | null>(null);

  protected readonly secret = signal('');
  protected readonly qrDataUrl = signal<string | null>(null);
  protected readonly recoveryCodes = signal<string[]>([]);
  protected readonly status = signal<MfaStatus | null>(null);
  protected readonly savedCodes = signal(false);
  protected readonly copied = signal(false);

  protected readonly confirmForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\s*\d{3}\s?\d{3}\s*$/)]],
  });

  protected readonly disableForm = this.fb.nonNullable.group({
    password: ['', [Validators.required]],
    code: ['', [Validators.required, Validators.minLength(6)]],
  });

  constructor() {
    if (this.duringSignIn) {
      // Enrolment is the next step of the sign-in; go straight to showing the secret.
      this.begin();
      return;
    }

    if (!this.auth.isAuthenticated()) {
      // Neither mid-sign-in nor signed in (a refresh loses the in-memory challenge).
      this.router.navigate(['/login']);
      return;
    }

    this.auth.mfaStatus().subscribe({
      next: (res) => {
        this.status.set(res.data);
        this.stage.set(res.data?.enabled ? 'enrolled' : 'start');
      },
      error: (err) => {
        this.stage.set('start');
        this.errorMessage.set(err?.error?.message || 'Could not load your two-step verification status.');
      },
    });
  }

  /** Generates a secret and shows it as a QR code and as a typed key. */
  protected begin(): void {
    this.submitting.set(true);
    this.errorMessage.set(null);

    const request: Observable<ApiResponse<MfaSetupStart>> = this.duringSignIn
      ? this.auth.mfaChallengeSetupStart(this.pending!.token)
      : this.auth.mfaSetupStart();

    request.subscribe({
      next: async (res) => {
        this.submitting.set(false);
        if (!res.success || !res.data) {
          this.errorMessage.set(res.message || 'Could not start setup.');
          this.stage.set('start');
          return;
        }
        this.secret.set(this.groupKey(res.data.secret));
        this.stage.set('confirm');
        await this.renderQr(res.data.otpAuthUri);
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Could not start setup. Please try again.');
        this.stage.set(this.duringSignIn ? 'start' : 'start');
      },
    });
  }

  protected confirm(): void {
    if (this.confirmForm.invalid) {
      this.confirmForm.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);
    const code = this.confirmForm.getRawValue().code.replace(/\s+/g, '');

    const request: Observable<ApiResponse<MfaSetupConfirm>> = this.duringSignIn
      ? this.auth.mfaChallengeSetupConfirm(this.pending!.token, code)
      : this.auth.mfaSetupConfirm(code);

    request.subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.success && res.data) {
          this.recoveryCodes.set(res.data.recoveryCodes);
          this.stage.set('codes');
        } else {
          this.errorMessage.set(res.message || 'That code was not accepted.');
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'That code was not accepted. Check your app and try again.');
        this.confirmForm.reset();
      },
    });
  }

  /** The recovery codes are acknowledged: finish the sign-in, or return to the app. */
  protected done(): void {
    if (this.duringSignIn) {
      this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard');
    } else {
      this.router.navigate(['/dashboard']);
    }
  }

  protected async copyCodes(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.recoveryCodes().join('\n'));
      this.copied.set(true);
    } catch {
      this.errorMessage.set('Could not copy automatically. Select the codes and copy them by hand.');
    }
  }

  protected downloadCodes(): void {
    const text =
      'SIDH Campaign recovery codes\n' +
      'Each code works once. Keep this file somewhere safe and private.\n\n' +
      this.recoveryCodes().join('\n') +
      '\n';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sidh-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected disable(): void {
    if (this.disableForm.invalid) {
      this.disableForm.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);
    const { password, code } = this.disableForm.getRawValue();

    this.auth.mfaDisable(password, code.trim()).subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.success) {
          // The server ended every session when it was turned off.
          this.auth.clearSession();
          this.router.navigate(['/login']);
        } else {
          this.errorMessage.set(res.message || 'Could not turn off two-step verification.');
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'Could not turn off two-step verification.');
        this.disableForm.controls.code.reset();
      },
    });
  }

  /** Leaves enrolment mid-sign-in without finishing it. */
  protected cancel(): void {
    if (this.duringSignIn) {
      this.auth.clearPendingMfa();
      this.router.navigate(['/login']);
    } else {
      this.router.navigate(['/dashboard']);
    }
  }

  /** "ABCDEFGH…" -> "ABCD EFGH …" so a key typed by hand is easier to check. */
  private groupKey(key: string): string {
    return key.replace(/(.{4})/g, '$1 ').trim();
  }

  private async renderQr(otpAuthUri: string): Promise<void> {
    try {
      // Loaded on demand so the QR library is not part of the page everyone downloads.
      const mod: any = await import('qrcode');
      const toDataURL = mod.toDataURL ?? mod.default?.toDataURL;
      this.qrDataUrl.set(await toDataURL(otpAuthUri, { margin: 1, width: 200 }));
    } catch {
      // The typed key below is enough to enrol; the QR code is a convenience.
      this.qrDataUrl.set(null);
    }
  }
}
