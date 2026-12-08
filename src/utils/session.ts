import { PATHS } from "@/router/paths";
import type { AuthUser, UserRole } from "@/types/account";

const PATIENT_PII_STORAGE_KEY = "hpms-patient-pii-unmasked";

const INTERNAL_ROLES: ReadonlySet<UserRole> = new Set([
  "admin",
  "physician",
  "nurse",
  "paraclinical_tech",
  "receptionist",
]);

export function isInternalRole(role?: string | null): boolean {
  if (!role) return false;
  const normalized = role.toLowerCase();
  return (
    INTERNAL_ROLES.has(role as UserRole) ||
    normalized === "admin" ||
    normalized === "doctor" ||
    normalized === "bacsi" ||
    normalized === "dieuduong" ||
    normalized === "paraclinical_technician" ||
    normalized === "kythuatviencls" ||
    normalized === "tiepdon" ||
    normalized === "nhanvientiepdon"
  );
}

export function readPatientPiiVisible(): boolean {
  try {
    const localValue = localStorage.getItem(PATIENT_PII_STORAGE_KEY);
    if (localValue !== null) {
      return localValue === "true";
    }
    const legacyValue = sessionStorage.getItem(PATIENT_PII_STORAGE_KEY);
    if (legacyValue !== null) {
      localStorage.setItem(PATIENT_PII_STORAGE_KEY, legacyValue);
      sessionStorage.removeItem(PATIENT_PII_STORAGE_KEY);
      return legacyValue === "true";
    }
    return false;
  } catch {
    return false;
  }
}

export function writePatientPiiVisible(visible: boolean): void {
  try {
    if (visible) {
      localStorage.setItem(PATIENT_PII_STORAGE_KEY, "true");
    } else {
      localStorage.removeItem(PATIENT_PII_STORAGE_KEY);
    }
    sessionStorage.removeItem(PATIENT_PII_STORAGE_KEY);
  } catch {
    // In-memory visibility remains available if storage is disabled.
  }
}

export function getUserInitials(name?: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export function getLoginPathForRole(role?: string | null): string {
  return isInternalRole(role) ? PATHS.AUTH.INTERNAL_LOGIN : PATHS.AUTH.LOGIN;
}

export function getDashboardPathForRole(role?: string | null): string {
  switch (role) {
    case "admin":
    case "ADMIN":
      return PATHS.DASHBOARD.ADMIN;
    case "physician":
    case "DOCTOR":
      return PATHS.DASHBOARD.PHYSICIAN;
    case "nurse":
    case "NURSE":
      return PATHS.DASHBOARD.NURSE;
    case "paraclinical_tech":
    case "PARACLINICAL_TECHNICIAN":
      return PATHS.CLINICAL.PARACLINICAL;
    case "receptionist":
    case "RECEPTIONIST":
      return PATHS.DASHBOARD.RECEPTIONIST;
    case "patient":
    case "PATIENT":
      return PATHS.PATIENT.PORTAL;
    default:
      return getLoginPathForRole(role);
  }
}

export interface ResolvedSecurityContext {
  displayName: string;
  username: string;
  department: string;
  initials: string;
  roleLabel: string;
  roleBadgeClass: string;
  isPatient: boolean;
  hasActiveSession: boolean;
  role?: UserRole | string;
}

const ROLE_DISPLAY: Record<string, { label: string; badgeClass: string }> = {
  admin: {
    label: "Quản trị BV",
    badgeClass: "border-role-admin-border bg-role-admin-bg text-role-admin",
  },
  physician: {
    label: "Bác sĩ",
    badgeClass: "border-role-doctor-border bg-role-doctor-bg text-role-doctor",
  },
  nurse: {
    label: "Điều dưỡng",
    badgeClass: "border-role-nurse-border bg-role-nurse-bg text-role-nurse",
  },
  paraclinical_tech: {
    label: "KTV Cận lâm sàng",
    badgeClass:
      "border-role-paraclinical-border bg-role-paraclinical-bg text-role-paraclinical",
  },
  receptionist: {
    label: "Tiếp đón",
    badgeClass:
      "border-role-receptionist-border bg-role-receptionist-bg text-role-receptionist",
  },
  patient: {
    label: "Bệnh nhân",
    badgeClass:
      "border-role-patient-border bg-role-patient-bg text-role-patient",
  },
};

const DEFAULT_SECURITY_FALLBACK = {
  displayName: "Tài khoản HPMS",
  username: "",
  department: "Bệnh viện HPMS",
  initials: "HP",
};

export function resolveSecurityContext(
  session: AuthUser | null,
  fallbackProfile: {
    displayName: string;
    username: string;
    department: string;
    initials: string;
  } = DEFAULT_SECURITY_FALLBACK,
  preferPatient = false,
): ResolvedSecurityContext {
  if (session) {
    const isPatient = session.role === "patient";
    const meta = ROLE_DISPLAY[session.role] ?? ROLE_DISPLAY.physician;
    return {
      displayName: session.name,
      username: session.id,
      department:
        session.department ||
        (isPatient ? "Hồ sơ sức khỏe cá nhân" : "Bệnh viện HPMS"),
      initials: getUserInitials(session.name),
      roleLabel: meta.label,
      roleBadgeClass: meta.badgeClass,
      isPatient,
      hasActiveSession: true,
      role: session.role,
    };
  }

  if (preferPatient) {
    const meta = ROLE_DISPLAY.patient;
    return {
      displayName: fallbackProfile.displayName,
      username: fallbackProfile.username,
      department: "Hồ sơ sức khỏe cá nhân",
      initials: fallbackProfile.initials,
      roleLabel: meta.label,
      roleBadgeClass: meta.badgeClass,
      isPatient: true,
      hasActiveSession: false,
      role: "patient",
    };
  }

  const doctorMeta = ROLE_DISPLAY.physician;
  return {
    ...fallbackProfile,
    roleLabel: doctorMeta.label,
    roleBadgeClass: doctorMeta.badgeClass,
    isPatient: false,
    hasActiveSession: false,
    role: "physician",
  };
}

export interface PendingAuthRedirect {
  to: string;
  passwordChangedNotice?: string;
}

let pendingAuthRedirect: PendingAuthRedirect | null = null;

export function setPendingAuthRedirect(
  redirect: PendingAuthRedirect | null,
): void {
  pendingAuthRedirect = redirect;
}

export function getPendingAuthRedirect(): PendingAuthRedirect | null {
  return pendingAuthRedirect;
}

export { PATIENT_PII_STORAGE_KEY };
