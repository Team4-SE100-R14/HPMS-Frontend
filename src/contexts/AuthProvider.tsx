import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useToast } from "@/components/ui/useToast";
import WorkstationLockOverlay from "@/components/security/WorkstationLockOverlay";
import { getErrorMessage } from "@/services/apiError";
import { authService } from "@/services/authService";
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
  setSessionProfileHint,
  subscribeSession,
} from "@/services/tokenStore";
import type { AuthTokenResponse } from "@/types/auth";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./authContext";

registerRefreshHandler(performTokenRefresh);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState<boolean>(
    () => !getAccessToken(),
  );
  const { show: showToast, clear: clearToast, node: toastNode } = useToast();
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

  // Hydrate full display name and avatar URL from /v1/auth/me once per signed-in subject.
  useEffect(() => {
    if (!hasSession || !claims?.sub) return;
    const controller = new AbortController();
    void authService
      .getCurrentAccount({ signal: controller.signal })
      .then((me) => {
        if (controller.signal.aborted) return;
        setSessionProfileHint({
          displayName: me.fullName || me.username,
          avatarUrl: me.avatarUrl ?? null,
        });
      })
      .catch(() => {
        // Non-fatal: header still shows JWT fallback initials/name.
      });
    return () => controller.abort();
  }, [hasSession, claims?.sub]);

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
      clearToast();
      setBootstrapping(false);
      return getSessionUser();
    },
    [clearToast],
  );

  const refreshSession = useCallback(() => runSingleFlightRefresh(), []);

  const logout = useCallback(
    async (options?: { allDevices?: boolean }) => {
      clearToast();
      try {
        await confirmServerLogout(options);
      } catch (error) {
        const detail = getErrorMessage(error);
        showToast(
          `Đã xóa phiên trên trình duyệt, nhưng không thể xác nhận thu hồi với máy chủ. (${detail})`,
          "error",
        );
        throw error;
      }
    },
    [clearToast, showToast],
  );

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
      {toastNode}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
