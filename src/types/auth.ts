/**
 * ==============================================================================
 * Identity, Access Management (IAM) & Staff Personnel Types
 * Aligned with Backend: com.hpms.entity.auth
 * ==============================================================================
 */

import type { ISODateString, ISODateTimeString } from "./common";

/**
 * Standard backend roles stored in DB (`user_account.role`, `medical_staff.role`).
 */
export type BackendRole =
  | "ADMIN"
  | "DOCTOR"
  | "NURSE"
  | "PARACLINICAL_TECHNICIAN"
  | "PATIENT";

/**
 * Localized Vietnamese role labels frequently used across frontend navigation and guards.
 */
export type VietnameseRole =
  | "Admin"
  | "BacSi"
  | "DieuDuong"
  | "KyThuatVienCLS"
  | "NhanVienTiepDon"
  | "Patient";

/**
 * Union role type accepting both backend ENUM values and frontend labels.
 */
export type Role = BackendRole | VietnameseRole;

/**
 * Biological gender options for personnel and patients.
 */
export type Gender = "MALE" | "FEMALE" | "OTHER";

export enum MfaMethod {
  TOTP = "TOTP",
  EMAIL = "EMAIL",
  SMS = "SMS",
}

/**
 * Department master classification.
 * Matches backend `com.hpms.entity.auth.Department`.
 */
export interface Department {
  departmentCode: string;
  departmentName: string;
  departmentType: string;
  isActive: boolean;
}

/**
 * System user authentication account.
 * Matches backend `com.hpms.entity.auth.UserAccount`.
 */
export interface UserAccount {
  userId: string;
  username: string;
  role: Role;
  isActive: boolean;
  mfaEnabled: boolean;
  mfaEnrolled: boolean;
  lastLoginAt?: ISODateTimeString | null;
  recoveryCodeRemaining: number;
  createdAt: ISODateTimeString;
}

/**
 * Hospital medical personnel master record.
 * Matches backend `com.hpms.entity.auth.MedicalStaff`.
 */
export interface MedicalStaff {
  staffId: string;
  accountId?: string | null;
  account?: UserAccount | null;
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender;
  citizenId?: string | null;
  phoneNumber: string;
  address: string;
  role: Role;
  departmentCode?: string | null;
  department?: Department | null;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Staff cross-assignment to departments.
 * Matches backend `com.hpms.entity.auth.StaffDepartment`.
 */
export interface StaffDepartment {
  id: string;
  departmentCode: string;
  department?: Department | null;
  staffId: string;
  staff?: MedicalStaff | null;
}

/**
 * User active session and token lifecycle.
 * Matches backend `com.hpms.entity.auth.Session`.
 */
export interface Session {
  id: string;
  userId: string;
  user?: UserAccount | null;
  refreshToken: string;
  accessToken?: string | null;
  createdAt: ISODateTimeString;
  expiredAt: ISODateTimeString;
  revokeAt?: ISODateTimeString | null;
}

/**
 * MFA Recovery backup code status.
 * Matches backend `com.hpms.entity.auth.MfaRecoveryCode`.
 */
export interface MfaRecoveryCode {
  recoveryCodeId: string;
  userId: string;
  isUsed: boolean;
  usedAt?: ISODateTimeString | null;
  createdAt: ISODateTimeString;
}

// ==============================================================================
// Authentication DTOs (Request / Response)
// ==============================================================================

export interface LoginPayload {
  username: string;
  password: string;
}

export interface LoginResponseData {
  accessToken: string;
  refreshToken: string;
  user: UserAccount;
  staff?: MedicalStaff | null;
  mfaRequired?: boolean;
}

export interface MfaVerifyPayload {
  userId: string;
  code: string;
  isRecoveryCode?: boolean;
}

