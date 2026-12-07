import { PATHS } from "@/router/paths";
import type { AuthUser, UserRole } from "@/types/account";
import { findDemoUserById } from "./demoUsers";

const SESSION_STORAGE_KEY = "hpms-demo-session";
export const AUTH_SESSION_KEY = "hpms-auth-session";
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
    normalized === "bacsi" ||
    normalized === "dieuduong" ||
    normalized === "kythuatviencls" ||
    normalized === "tiepdon" ||
    normalized === "nhanvientiepdon"
  );
}

/**
 * Read active demo user session from localStorage (migrating any legacy
 * sessionStorage entry so opening links in new tabs does not cache-miss).
 */
export function readDemoSession(): AuthUser | null {
  try {
    const demoRaw = localStorage.getItem(SESSION_STORAGE_KEY);
    const authRaw = localStorage.getItem(AUTH_SESSION_KEY);
    const legacyRaw =
      !demoRaw && !authRaw ? sessionStorage.getItem(SESSION_STORAGE_KEY) : null;
    const raw = demoRaw || authRaw || legacyRaw;
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<AuthUser> | null;
    if (
      !parsed ||
      typeof parsed.id !== "string" ||
      typeof parsed.role !== "string"
    ) {
      return null;
    }

    const matchedDemo = findDemoUserById(parsed.id);
    const resolved: AuthUser = {
      id: parsed.id,
      name: parsed.name || matchedDemo?.name || parsed.id,
      role: parsed.role as UserRole,
      department: parsed.department ?? matchedDemo?.department,
      avatar: parsed.avatar,
    };

    if (legacyRaw || !demoRaw || !authRaw) {
      const serialized = JSON.stringify(resolved);
      localStorage.setItem(SESSION_STORAGE_KEY, serialized);
      localStorage.setItem(AUTH_SESSION_KEY, serialized);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }

    return resolved;
  } catch {
    return null;
  }
}

export function writeDemoSession(user: AuthUser): void {
  try {
    const serialized = JSON.stringify({
      id: user.id,
      name: user.name,
      role: user.role,
      department: user.department,
      avatar: user.avatar,
    });
    localStorage.setItem(SESSION_STORAGE_KEY, serialized);
    localStorage.setItem(AUTH_SESSION_KEY, serialized);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Storage may be unavailable in private or locked browser contexts.
  }
}

export function clearDemoSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem(PATIENT_PII_STORAGE_KEY);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(PATIENT_PII_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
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
      return PATHS.DASHBOARD.ADMIN;
    case "physician":
      return PATHS.DASHBOARD.PHYSICIAN;
    case "nurse":
      return PATHS.DASHBOARD.NURSE;
    case "paraclinical_tech":
      return PATHS.CLINICAL.PARACLINICAL;
    case "receptionist":
      return PATHS.DASHBOARD.RECEPTIONIST;
    case "patient":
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

export function resolveSecurityContext(
  fallbackProfile: {
    displayName: string;
    username: string;
    department: string;
    initials: string;
  },
  preferPatient = false,
): ResolvedSecurityContext {
  const session = readDemoSession();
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
      displayName: "Nguyễn Văn An",
      username: "BN-26-0001",
      department: "Hồ sơ sức khỏe cá nhân",
      initials: "VA",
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

export { PATIENT_PII_STORAGE_KEY, SESSION_STORAGE_KEY };
