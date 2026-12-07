import type { AuthUser } from "@/types/account";
import {
  AUTH_SESSION_KEY,
  clearDemoSession,
  readDemoSession,
  writeDemoSession,
} from "@/utils/session";

export { AUTH_SESSION_KEY };

export function saveAuthSession(user: AuthUser) {
  writeDemoSession(user);
}

export function readAuthSession(): AuthUser | null {
  return readDemoSession();
}

export function clearAuthSession() {
  clearDemoSession();
}
