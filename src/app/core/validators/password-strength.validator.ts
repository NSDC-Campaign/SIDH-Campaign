import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Mirrors the API's password rule so the user is told before submitting rather than
 * after a round trip: at least three of upper-case letter, lower-case letter,
 * number and symbol. Length is checked separately (minLength 8). The API remains
 * the authority; this only gives earlier feedback.
 *
 * Surfaces as the `passwordStrength` error.
 */
export function passwordStrengthValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value: string = control.value ?? '';
    if (!value) return null; // `required` reports an empty value

    const classes =
      Number(/[A-Z]/.test(value)) +
      Number(/[a-z]/.test(value)) +
      Number(/[0-9]/.test(value)) +
      Number(/[^A-Za-z0-9]/.test(value));

    return classes >= 3 ? null : { passwordStrength: true };
  };
}
