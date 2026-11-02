import type { VietnameseRole } from './auth';

/** Lifecycle state of a system account, as shown in the account table. */
export type AccountStatus = 'active' | 'locked' | 'pending_activation';

/** TOTP enrollment state; `not_enrolled` forces the first-login setup screen. */
export type TotpEnrollmentStatus = 'not_enrolled' | 'enrolled';

/** Reasons a user can raise when asking an administrator to reset their password. */
export type PasswordResetReason =
  | 'forgot_password'
  | 'account_locked'
  | 'lost_authenticator_device';

/** A row of the account directory managed by an administrator. */
export type ManagedAccount = {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: VietnameseRole;
  department: string;
  status: AccountStatus;
  totpStatus: TotpEnrollmentStatus;
  /** Shown as `n/8` in the MFA column. */
  recoveryCodesLeft: number;
  lastLoginAt: string;
  /** Human-readable remaining lock time, e.g. `07:24`. */
  lockedUntilLabel?: string;
  isCurrentUser?: boolean;
};

/** Values collected by the create-account dialog before any role-specific rules run. */
export type CreateAccountDraft = {
  role: VietnameseRole;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  identityNumber: string;
  department: string;
};

export type AccountFilter = {
  query: string;
  role: VietnameseRole | 'all';
  status: AccountStatus | 'all';
};
