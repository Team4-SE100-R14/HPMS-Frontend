import type { AuthUser } from "@/types/account";
import type { AccessTokenClaims } from "@/types/auth";
import { claimsToAuthUser, decodeAccessToken } from "@/utils/jwt";

type RefreshHandler = () => Promise<string | null>;
type SessionListener = () => void;

let currentAccessToken: string | null = null;
let currentClaims: AccessTokenClaims | null = null;
let currentDisplayHint: string | null = null;

let refreshHandler: RefreshHandler | null = null;
let activeRefreshPromise: Promise<string | null> | null = null;
let bootstrapPromise: Promise<string | null> | null = null;
let sessionExpiredCallback: (() => void) | null = null;

const listeners = new Set<SessionListener>();

function emitChange(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Keep notifying other subscribers if one throws.
    }
  });
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function registerRefreshHandler(handler: RefreshHandler | null): void {
  refreshHandler = handler;
}

export function setOnSessionExpired(handler: (() => void) | null): void {
  sessionExpiredCallback = handler;
}

export function notifySessionExpired(): void {
  sessionExpiredCallback?.();
}

export function setSession(
  accessToken: string,
  displayHint?: string | null,
): AccessTokenClaims | null {
  const decoded = decodeAccessToken(accessToken);
  if (!decoded) {
    clearSession();
    return null;
  }

  currentAccessToken = accessToken;
  currentClaims = decoded;
  if (displayHint !== undefined) {
    currentDisplayHint = displayHint?.trim() || null;
  }
  bootstrapPromise = null;
  emitChange();
  return decoded;
}

export function clearSession(): void {
  const hadSession =
    currentAccessToken !== null ||
    currentClaims !== null ||
    currentDisplayHint !== null;

  currentAccessToken = null;
  currentClaims = null;
  currentDisplayHint = null;
  bootstrapPromise = null;

  if (hadSession) {
    emitChange();
  }
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}

export function getSessionClaims(): AccessTokenClaims | null {
  return currentClaims;
}

export function getSessionUser(): AuthUser | null {
  if (!currentClaims) return null;
  return claimsToAuthUser(currentClaims, currentDisplayHint);
}

/**
 * Deduplicate concurrent refresh calls at module scope so React StrictMode and
 * parallel 401 responses never reuse an already-rotated refresh token.
 */
export async function runSingleFlightRefresh(): Promise<string | null> {
  if (!refreshHandler) {
    return null;
  }

  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const handler = refreshHandler;
  activeRefreshPromise = (async () => {
    try {
      return await handler();
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

/**
 * Deduplicate initial mount session restore across React 19 StrictMode double-mounts.
 */
export async function bootstrapSessionOnce(): Promise<string | null> {
  if (currentAccessToken && currentClaims) {
    return currentAccessToken;
  }
  if (!refreshHandler) {
    return null;
  }
  if (!bootstrapPromise) {
    bootstrapPromise = runSingleFlightRefresh();
  }
  return bootstrapPromise;
}

/**
 * Reset all in-memory auth state. Intended strictly for unit tests.
 */
export function resetTokenStoreForTests(): void {
  currentAccessToken = null;
  currentClaims = null;
  currentDisplayHint = null;
  refreshHandler = null;
  activeRefreshPromise = null;
  bootstrapPromise = null;
  sessionExpiredCallback = null;
  listeners.clear();
}

