import type { AuthUser, UserRole } from "@/types/account";
import type {
  AccessTokenClaims,
  BackendRole,
  Role,
  VietnameseRole,
} from "@/types/auth";

const BACKEND_TO_USER_ROLE: Readonly<Record<BackendRole, UserRole>> = {
  ADMIN: "admin",
  DOCTOR: "physician",
  NURSE: "nurse",
  PARACLINICAL_TECHNICIAN: "paraclinical_tech",
  RECEPTIONIST: "receptionist",
  PATIENT: "patient",
};

const USER_TO_VIETNAMESE_ROLE: Readonly<Record<UserRole, VietnameseRole>> = {
  admin: "Admin",
  physician: "BacSi",
  nurse: "DieuDuong",
  paraclinical_tech: "KyThuatVienCLS",
  receptionist: "NhanVienTiepDon",
  patient: "Patient",
};

const VIETNAMESE_TO_USER_ROLE: Readonly<Record<VietnameseRole, UserRole>> = {
  Admin: "admin",
  BacSi: "physician",
  DieuDuong: "nurse",
  KyThuatVienCLS: "paraclinical_tech",
  NhanVienTiepDon: "receptionist",
  Patient: "patient",
};

const USER_ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  admin: "Quản trị viên",
  physician: "Bác sĩ",
  nurse: "Điều dưỡng",
  paraclinical_tech: "KTV Cận lâm sàng",
  receptionist: "Tiếp đón",
  patient: "Bệnh nhân",
};

/**
 * Decode a base64url JWT segment safely as UTF-8 JSON without logging token contents.
 */
export function decodeJwtPayload<T = Record<string, unknown>>(
  token: string,
): T | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder("utf-8").decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

/**
 * Decode and validate an HPMS `access` JWT payload.
 */
export function decodeAccessToken(token: string): AccessTokenClaims | null {
  const payload = decodeJwtPayload<Partial<AccessTokenClaims>>(token);
  if (!payload) return null;
  if (typeof payload.sub !== "string" || !payload.sub.trim()) return null;
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
    return null;
  }
  if (payload.token_type !== "access") return null;

  return payload as AccessTokenClaims;
}

/**
 * Check whether JWT `exp` (epoch seconds) is expired or within `bufferSeconds` of expiry.
 */
export function isTokenExpired(
  claims: Pick<AccessTokenClaims, "exp">,
  bufferSeconds = 30,
  nowMs = Date.now(),
): boolean {
  return claims.exp * 1000 <= nowMs + bufferSeconds * 1000;
}

export function backendRoleToUserRole(role?: string | null): UserRole | null {
  if (!role) return null;
  return BACKEND_TO_USER_ROLE[role as BackendRole] ?? null;
}

export function userRoleToVietnameseRole(
  role?: UserRole | null,
): VietnameseRole | null {
  if (!role) return null;
  return USER_TO_VIETNAMESE_ROLE[role] ?? null;
}

export function normalizeAllowedRole(role: Role): UserRole | null {
  return (
    BACKEND_TO_USER_ROLE[role as BackendRole] ??
    VIETNAMESE_TO_USER_ROLE[role as VietnameseRole] ??
    null
  );
}

/**
 * Derive frontend `AuthUser` from decoded access token claims.
 */
export function claimsToAuthUser(
  claims: AccessTokenClaims,
  displayHint?: string | null,
): AuthUser | null {
  const userRole = backendRoleToUserRole(claims.role);
  if (!userRole) return null;

  const trimmedHint = displayHint?.trim();
  const shortId = claims.sub.length > 10 ? claims.sub.slice(0, 8) : claims.sub;
  const fallbackName = `${USER_ROLE_LABELS[userRole]} (${shortId})`;
  const primaryDepartment =
    Array.isArray(claims.khoaPhongIds) && claims.khoaPhongIds.length > 0
      ? claims.khoaPhongIds[0]
      : undefined;

  return {
    id: claims.sub,
    name: trimmedHint || fallbackName,
    role: userRole,
    department: primaryDepartment,
  };
}

