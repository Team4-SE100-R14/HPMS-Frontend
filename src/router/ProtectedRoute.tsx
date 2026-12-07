import { useState, type FormEvent, type ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import Button from "@/components/ui/Button";
import { AlertCircle, Lock, ShieldCheck } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuth } from "@/hooks/useAuth";
import type { Role } from "@/types";
import { getErrorMessage } from "@/services/apiError";
import { authService } from "@/services/authService";
import { clearSession } from "@/services/tokenStore";
import { backendRoleToUserRole, normalizeAllowedRole } from "@/utils/jwt";
import { getDashboardPathForRole, getLoginPathForRole } from "@/utils/session";
import { PATHS } from "./paths";

const INTERNAL_ROUTE_PREFIXES = [
  "/admin",
  "/clinical",
  "/paraclinical",
  "/nurse",
  "/reception",
];

export type { Role };

export interface ProtectedRouteProps {
  /**
   * Specific roles permitted to access this route.
   * If undefined or empty, any authenticated user can access.
   */
  allowedRoles?: Role[];
  /**
   * Master toggle for route protection.
   * Defaults to `false` (turned off) during initial development so routes can be freely accessed.
   * Toggle to `true` when authentication and role workflows are implemented.
   */
  enabled?: boolean;
  children?: ReactNode;
}

function ForcePasswordChangeView({ loginPath }: { loginPath: string }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu mới và xác nhận mật khẩu không khớp.");
      return;
    }
    setSubmitting(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      clearSession({ broadcast: true });
      navigate(loginPath, {
        replace: true,
        state: {
          passwordChangedNotice:
            "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.",
        },
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setError("");
    setSubmitting(true);
    try {
      await logout();
      navigate(loginPath, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-clinical-md sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-surface text-brand-deep">
            <Lock aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
          </div>
          <div>
            <h1 className="heading-page text-text-primary">
              Bắt buộc đổi mật khẩu
            </h1>
            <p className="caption-meta text-text-muted">
              Bạn đang sử dụng mật khẩu tạm thời. Vui lòng đặt mật khẩu mới để
              tiếp tục.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <PasswordInput
            id="force-current-password"
            label="Mật khẩu hiện tại (mật khẩu tạm)"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <PasswordInput
            id="force-new-password"
            label="Mật khẩu mới"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <PasswordInput
            id="force-confirm-password"
            label="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />

          {error && (
            <div
              role="alert"
              className="body-clinical flex items-start gap-2 rounded-lg border border-cpoe-block-border bg-cpoe-block-bg p-3 text-cpoe-block"
            >
              <AlertCircle
                aria-hidden="true"
                strokeWidth={1.75}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <p>{error}</p>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={handleLogout}
            >
              Đăng xuất
            </Button>
            <Button
              type="submit"
              disabled={
                submitting ||
                !currentPassword ||
                !newPassword ||
                !confirmPassword
              }
            >
              {submitting ? "Đang cập nhật…" : "Đổi mật khẩu"}
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}

/**
 * Route Guard Component (RoleGuardedRoute)
 *
 * Enforces real JWT session restoration and RBAC based on claims inside the
 * verified in-memory access token.
 */
export function ProtectedRoute({
  allowedRoles,
  enabled = false,
  children,
}: ProtectedRouteProps) {
  const location = useLocation();
  const { status, isAuthenticated, user, claims, mustChangePassword } =
    useAuth();

  if (!enabled) {
    return children ? <>{children}</> : <Outlet />;
  }

  if (status === "loading") {
    return (
      <main
        aria-busy="true"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-4 text-text-muted"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-surface text-brand-deep">
          <ShieldCheck
            aria-hidden="true"
            strokeWidth={1.75}
            className="h-6 w-6 animate-pulse"
          />
        </div>
        <p className="body-clinical">Đang khôi phục phiên đăng nhập…</p>
      </main>
    );
  }

  const isInternalRoute = INTERNAL_ROUTE_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix),
  );

  if (!isAuthenticated || !user || !claims) {
    return (
      <Navigate
        to={isInternalRoute ? PATHS.AUTH.INTERNAL_LOGIN : PATHS.AUTH.LOGIN}
        state={{ from: location }}
        replace
      />
    );
  }

  const jwtUserRole = backendRoleToUserRole(claims.role) ?? user.role;

  if (mustChangePassword) {
    return <ForcePasswordChangeView loginPath={getLoginPathForRole(jwtUserRole)} />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const normalizedAllowed = allowedRoles
      .map(normalizeAllowedRole)
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (!jwtUserRole || !normalizedAllowed.includes(jwtUserRole)) {
      return <Navigate to={getDashboardPathForRole(jwtUserRole)} replace />;
    }
  }

  return children ? <>{children}</> : <Outlet />;
}

export default ProtectedRoute;
