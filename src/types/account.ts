import type { TotpEnrollmentStatus, UserRole } from './auth';

/** Lifecycle state of a system account, as shown in the account table. */
export type AccountStatus = 'active' | 'locked' | 'pending_activation';

/** A row of the account directory managed by an administrator. */
export type ManagedAccount = {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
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
  role: UserRole;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  identityNumber: string;
  department: string;
};

export type AccountFilter = {
  query: string;
  role: UserRole | 'all';
  status: AccountStatus | 'all';
};
