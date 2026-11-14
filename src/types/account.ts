/**
 * Account directory models used by the auth and administration screens.
 * Role keys follow the prototype vocabulary; the backend enums in
 * `src/types/auth.ts` (`BackendRole`, `VietnameseRole`) are the mapping target
 * once `src/services/` replaces this display data.
 */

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
