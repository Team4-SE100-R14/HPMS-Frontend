import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { Role } from "@/types";
import { PATHS } from "./paths";
import { readAuthSession } from "@/utils/authSession";
import { getDashboardPathForRole } from "@/utils/session";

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

/**
 * Route Guard Component (RoleGuardedRoute)
 *
 * Provides authentication and role-based access control (RBAC).
 * Currently turned off (`enabled = false`) by default.
 */
export function ProtectedRoute({
  allowedRoles,
  enabled = false,
  children,
}: ProtectedRouteProps) {
  const location = useLocation();

  // If route protection is turned off, render the route directly without blocking
  if (!enabled) {
    return children ? <>{children}</> : <Outlet />;
  }

  // Placeholder authentication state (to be connected to auth context/service later)
  const session = readAuthSession();
  const isAuthenticated = !!session;
  const roleMap: Record<string, Role> = {
    admin: "Admin",
    physician: "BacSi",
    nurse: "DieuDuong",
    paraclinical_tech: "KyThuatVienCLS",
    receptionist: "NhanVienTiepDon",
    patient: "Patient",
  };
  const userRole: Role | null = session ? roleMap[session.role] : null;

  if (!isAuthenticated) {
    const isInternalRoute = INTERNAL_ROUTE_PREFIXES.some((prefix) =>
      location.pathname.startsWith(prefix),
    );
    return (
      <Navigate
        to={isInternalRoute ? PATHS.AUTH.INTERNAL_LOGIN : PATHS.AUTH.LOGIN}
        state={{ from: location }}
        replace
      />
    );
  }

  if (
    allowedRoles &&
    allowedRoles.length > 0 &&
    (!userRole || !allowedRoles.includes(userRole))
  ) {
    return <Navigate to={getDashboardPathForRole(session?.role)} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

export default ProtectedRoute;
