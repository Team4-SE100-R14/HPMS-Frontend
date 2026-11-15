import type { AuthUser } from "@/types/account";

export const AUTH_SESSION_KEY = "hpms-auth-session";

export function saveAuthSession(user: AuthUser) {
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
}

export function readAuthSession(): AuthUser | null {
  try {
    const value = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || "null");
    return value && typeof value.id === "string" && typeof value.role === "string"
      ? (value as AuthUser)
      : null;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_SESSION_KEY);
}
