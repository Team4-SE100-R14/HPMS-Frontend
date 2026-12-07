import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authService } from "@/services/authService";
import {
  bootstrapSessionOnce,
  clearSession,
  getAccessToken,
  getSessionClaims,
  getSessionUser,
  registerRefreshHandler,
  runSingleFlightRefresh,
  setOnSessionExpired,
  setSession,
  subscribeSession,
} from "@/services/tokenStore";
import type { AuthTokenResponse } from "@/types/auth";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./authContext";

async function performTokenRefresh(): Promise<string | null> {
  try {
    const response = await authService.refreshToken();
    const decoded = setSession(response.accessToken);
    return decoded ? response.accessToken : null;
  } catch {
    return null;
  }
}

registerRefreshHandler(performTokenRefresh);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState<boolean>(
    () => !getAccessToken(),
  );
  const [, setVersion] = useState(0);

  const syncFromStore = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    registerRefreshHandler(performTokenRefresh);
    setOnSessionExpired(() => {
      clearSession();
    });

    const unsubscribe = subscribeSession(syncFromStore);
    let cancelled = false;

    if (!getAccessToken()) {
      void bootstrapSessionOnce().finally(() => {
        if (!cancelled) {
          setBootstrapping(false);
        }
      });
    }

    return () => {
      cancelled = true;
      unsubscribe();
      setOnSessionExpired(null);
    };
  }, [syncFromStore]);

  const claims = getSessionClaims();
  const user = getSessionUser();
  const hasSession = Boolean(getAccessToken() && claims && user);

  // Proactively refresh the access token 60s before expiry while authenticated.
  useEffect(() => {
    if (!hasSession || !claims?.exp) return;
    const msBeforeExpiry = claims.exp * 1000 - Date.now() - 60_000;
    const delayMs = Math.max(5_000, msBeforeExpiry);

    const timer = window.setTimeout(() => {
      void runSingleFlightRefresh().then((newToken) => {
        if (!newToken) {
          clearSession();
        }
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [hasSession, claims?.exp]);

  const completeAuthSession = useCallback(
    (tokenResponse: AuthTokenResponse, displayHint?: string | null) => {
      setSession(tokenResponse.accessToken, displayHint);
      setBootstrapping(false);
      return getSessionUser();
    },
    [],
  );

  const refreshSession = useCallback(() => runSingleFlightRefresh(), []);

  const logout = useCallback(async (options?: { allDevices?: boolean }) => {
    try {
      if (getAccessToken()) {
        await authService.logout({ allDevices: options?.allDevices });
      }
    } catch {
      // Clear local in-memory session even if the token already expired or network failed.
    } finally {
      clearSession();
    }
  }, []);

  const status: AuthStatus = bootstrapping
    ? "loading"
    : hasSession
      ? "authenticated"
      : "unauthenticated";

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      isAuthenticated: status === "authenticated",
      isLoading: status === "loading",
      user,
      claims,
      mustChangePassword: Boolean(claims?.pwd_change_required),
      completeAuthSession,
      refreshSession,
      logout,
    }),
    [status, user, claims, completeAuthSession, refreshSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
