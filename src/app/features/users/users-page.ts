import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiResponse } from '../../core/models/auth.models';
import { RoleOption, StaffUser, UserStatus } from '../../core/models/user.models';
import { UserService } from '../../core/services/user.service';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';

/**
 * Staff accounts. New users get an e-mail with a link and choose their own password, so nobody here ever knows it.
 * Accounts are deactivated, not deleted. The API decides who may change whom; this page only hides what it would refuse.
 */
@Component({
  selector: 'app-users-page',
  imports: [ReactiveFormsModule, PortalNav],
  templateUrl: './users-page.html',
  styleUrl: './users-page.scss',
})
export class UsersPage {
  private readonly api = inject(UserService);
  private readonly fb = inject(FormBuilder);

  protected readonly users = signal<StaffUser[]>([]);
  protected readonly roles = signal<RoleOption[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; kind: 'success' | 'warning' | 'danger' } | null>(null);

  protected readonly search = signal('');
  protected readonly shown = computed(() => {
    const text = this.search().trim().toLowerCase();
    return text
      ? this.users().filter((u) => [u.fullName, u.userName, u.email, u.role].some((v) => v?.toLowerCase().includes(text)))
      : this.users();
  });

  /** The open form: 'new', the user being edited, or closed. */
  protected readonly editing = signal<StaffUser | 'new' | null>(null);
  protected readonly editedUser = computed(() => {
    const e = this.editing();
    return e === 'new' ? null : e;
  });
  protected readonly formError = signal<string | null>(null);
  /** A role that is held but cannot be given from here (Agent, or one's own): shown so that saving keeps it. */
  protected readonly extraRole = computed(() => {
    const role = this.editedUser()?.role;
    return role && !this.roles().some((r) => r.name === role) ? role : null;
  });
  protected readonly pickedRole = signal('');
  protected readonly roleHelp = computed(() => this.roles().find((r) => r.name === this.pickedRole())?.description ?? '');

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    userName: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(200)]],
    role: ['', Validators.required],
  });

  constructor() {
    this.form.controls.role.valueChanges.subscribe((role) => this.pickedRole.set(role));
    this.load();
  }

  protected badge(status: UserStatus): string {
    return { Active: 'text-bg-success', Invited: 'text-bg-warning', Deactivated: 'text-bg-secondary' }[status];
  }

  protected openNew(): void {
    this.open('new', { fullName: '', userName: '', email: '', role: '' });
  }

  protected openEdit(u: StaffUser): void {
    this.open(u, { fullName: u.fullName ?? '', userName: u.userName, email: u.email ?? '', role: u.role });
  }

  protected close(): void {
    if (!this.busy()) this.editing.set(null);
  }

  protected invalid(name: 'fullName' | 'userName' | 'email' | 'role'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected save(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const user = this.editedUser();
    // getRawValue: the username and one's own role are disabled when editing.
    const { userName, ...rest } = this.form.getRawValue();
    this.formError.set(null);
    this.run(
      user ? this.api.update(user.userId, rest) : this.api.create({ ...rest, userName }),
      () => this.editing.set(null),
      (text) => this.formError.set(text),
    );
  }

  protected resend(u: StaffUser): void {
    if (!this.busy()) this.run(this.api.resendInvite(u.userId));
  }

  protected toggleActive(u: StaffUser): void {
    if (this.busy()) return;
    const activate = u.status === 'Deactivated';
    const name = u.fullName || u.userName;
    if (!activate && !confirm(`Deactivate ${name}?\n\nThey are signed out at once and cannot sign in until you activate them again.`)) return;
    this.run(this.api.setActive(u.userId, activate));
  }

  protected load(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (res) => {
        this.users.set(res.data?.users ?? []);
        this.roles.set(res.data?.roles ?? []);
        this.loadFailed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  private open(target: StaffUser | 'new', value: { fullName: string; userName: string; email: string; role: string }): void {
    this.formError.set(null);
    this.message.set(null);
    this.form.reset(value);
    const { userName, role } = this.form.controls;
    if (target === 'new') userName.enable();
    else userName.disable();
    if (target !== 'new' && target.isSelf) role.disable();
    else role.enable();
    this.editing.set(target);
  }

  private run(call: Observable<ApiResponse<string>>, done?: () => void, failed?: (text: string) => void): void {
    this.busy.set(true);
    this.message.set(null);
    call.subscribe({
      next: (res) => {
        this.busy.set(false);
        done?.();
        this.message.set({ text: res.message, kind: res.data === 'email-failed' ? 'warning' : 'success' });
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        const text = err?.error?.message || 'Something went wrong. Please try again.';
        if (failed) failed(text);
        else this.message.set({ text, kind: 'danger' });
      },
    });
  }
}
