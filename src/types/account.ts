/**
 * Account directory models used by the auth and administration screens.
 */

import type { BackendRole, Gender } from "./auth";
import type { ISODateString, ISODateTimeString, PaginationMeta } from "./common";

export type UserRole =
  | "admin"
  | "physician"
  | "nurse"
  | "paraclinical_tech"
  | "receptionist"
  | "patient";

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  department?: string;
  avatar?: string;
}

export type HospitalRole = Exclude<UserRole, "patient">;

export type AccountStatus = "Đang hoạt động" | "Đã khóa";

export interface HospitalAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: HospitalRole;
  roleTitle: string;
  clinic: string;
  facility: string;
  permissions: string[];
  status: AccountStatus;
  mfaEnabled: boolean;
  lastLogin: string;
  workstation: string;
  isRoot?: boolean;
}

export type AdminAccountStatus = "ACTIVE" | "LOCKED" | "NO_ACCOUNT";

export type StaffAccountFilterStatus = "ACTIVE" | "LOCKED";

export type StaffRole = Exclude<BackendRole, "PATIENT">;

export type CreatableStaffRole = Exclude<StaffRole, "ADMIN">;

export interface StaffAccountResponse {
  staffId: string;
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender;
  address: string;
  role: StaffRole;
  status: AdminAccountStatus;
  departmentCodes: string[];
  citizenIdMasked: string | null;
  phoneNumberMasked: string | null;
  mfaEnrolled: boolean;
  recoveryCodesRemaining: number;
  mustChangePassword: boolean;
  lastLoginAt: ISODateTimeString | null;
  createdAt: ISODateTimeString;
}

export interface CreateStaffAccountRequest {
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender;
  phoneNumber: string;
  citizenId?: string;
  address: string;
  role: CreatableStaffRole;
  departmentCodes: string[];
}

export interface UpdateStaffAccountRequest {
  fullName?: string;
  dateOfBirth?: ISODateString;
  gender?: Gender;
  phoneNumber?: string;
  citizenId?: string;
  address?: string;
  departmentCodes?: string[];
}

export interface StaffAccountCreatedResponse {
  account: StaffAccountResponse;
  temporaryPassword: string;
}

export interface TemporaryPasswordResponse {
  staffId: string;
  temporaryPassword: string;
}

export interface AccountReasonRequest {
  reason: string;
}

export interface PatientAccountAdminResponse {
  patientCode: string;
  fullName: string;
  status: AdminAccountStatus;
  mfaEnrolled: boolean;
  recoveryCodesRemaining: number;
  mustChangePassword: boolean;
  lastLoginAt: ISODateTimeString | null;
  accountCreatedAt: ISODateTimeString | null;
  phoneNumberMasked?: string | null;
  citizenIdMasked?: string | null;
  healthRecordId?: string | null;
  healthRecordStatus?: "ACTIVE" | "LOCKED" | null;
  healthRecordLockReason?: string | null;
  healthRecordLockedAt?: ISODateTimeString | null;
}

export interface PatientAccountListQuery {
  status?: AdminAccountStatus;
  q?: string;
  page?: number;
  size?: number;
}

export interface PatientAccountListResult {
  items: PatientAccountAdminResponse[];
  pagination: PaginationMeta;
}

export interface PatientTemporaryPasswordResponse {
  patientCode: string;
  temporaryPassword: string;
}

export interface StaffAccountListQuery {
  role?: StaffRole;
  status?: StaffAccountFilterStatus;
  departmentCode?: string;
  q?: string;
  /** 0-indexed page number expected by backend Spring PageRequest. */
  page?: number;
  size?: number;
}

export interface StaffAccountListResult {
  items: StaffAccountResponse[];
  pagination: PaginationMeta;
}
