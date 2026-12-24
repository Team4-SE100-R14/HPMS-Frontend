import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Toast } from "@/components/ui/Toast";
import WorkstationLockOverlay from "@/components/security/WorkstationLockOverlay";
import { getErrorMessage } from "@/services/apiError";
import {
  confirmServerLogout,
  performTokenRefresh,
} from "@/services/authSession";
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

registerRefreshHandler(performTokenRefresh);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState<boolean>(
    () => !getAccessToken(),
  );
  const [logoutError, setLogoutError] = useState<string | null>(null);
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
      setLogoutError(null);
      setBootstrapping(false);
      return getSessionUser();
    },
    [],
  );

  const refreshSession = useCallback(() => runSingleFlightRefresh(), []);

  const logout = useCallback(async (options?: { allDevices?: boolean }) => {
    setLogoutError(null);
    try {
      await confirmServerLogout(options);
    } catch (error) {
      const detail = getErrorMessage(error);
      setLogoutError(
        `Không thể xác nhận đăng xuất với máy chủ. Phiên của bạn vẫn có thể còn hiệu lực — vui lòng thử lại. (${detail})`,
      );
      throw error;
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

  return (
    <AuthContext.Provider value={value}>
      {children}
      <WorkstationLockOverlay />
      {logoutError && (
        <Toast
          tone="error"
          message={logoutError}
          onClose={() => setLogoutError(null)}
        />
      )}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
