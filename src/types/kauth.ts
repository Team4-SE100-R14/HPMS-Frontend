/**
 * Authentication domain types for the HPMS login, password-recovery and TOTP flows.
 * Field names mirror the backend contract discussed in HPMS-Docs (roles, MFA state);
 * values are still hardcoded until the API integration.
 */

export type UserRole =
  | 'admin'
  | 'physician'
  | 'nurse'
  | 'paraclinical_tech'
  | 'receptionist'
  | 'patient';

/** TOTP enrollment state of an account; `not_enrolled` forces the first-login setup screen. */
export type TotpEnrollmentStatus = 'not_enrolled' | 'enrolled';

/** Which credential step the login flow is showing. */
export type LoginFlowStep = 'credentials' | 'totp-setup' | 'totp-verify';

/** Reasons a user can raise when asking an administrator to reset their password. */
export type PasswordResetReason =
  | 'forgot_password'
  | 'account_locked'
  | 'lost_authenticator_device';

export type AuthIdentity = {
  /** Staff code (`NV-26-004`) or patient code (`BN-26-0089`). */
  id: string;
  displayName: string;
  role: UserRole;
  department?: string;
};

export type TotpVerificationDraft = {
  code: string;
  recoveryCode: string;
};
