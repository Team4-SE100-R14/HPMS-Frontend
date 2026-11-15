import {
  createBrowserRouter,
  Navigate,
  type RouteObject,
} from "react-router-dom";
import AccountSecurityPage from "@/pages/account/AccountSecurityPage";
import AuthenticatorSetupPage from "@/pages/auth/AuthenticatorSetupPage";
import { PATHS } from "./paths";
import { ProtectedRoute } from "./ProtectedRoute";
import { AccountsPage } from "@/pages/admin/AccountsPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { InternalLoginPage } from "@/pages/auth/InternalLoginPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import PatientDashboardPage from "@/pages/patient/PatientDashboardPage";

/**
 * ============================================================================
 * HOW TO ATTACH A NEW PAGE (HƯỚNG DẪN THÊM TRANG MỚI CHO TEAM):
 * ============================================================================
 * 1. Add your path in `src/router/paths.ts` (e.g. PATHS.CLINICAL.CONSULTATION)
 * 2. Import your page from `src/pages/...`
 * 3. Add an entry `{ path: PATHS...., element: <YourPage /> }` to the
 *    corresponding section below:
 *    - `publicRoutes`   : Unauthenticated pages (Login, landing)
 *    - `clinicalRoutes` : Doctor, Nurse & CLS Technician modules
 *    - `patientRoutes`  : Patient Self-Service Portal modules
 *    - `adminRoutes`    : Hospital Administration & Report modules
 * ============================================================================
 */

/** 1. Public Routes (Khách vãng lai & Đăng nhập) */
const publicRoutes: RouteObject[] = [
  // The portal has no marketing page: "/" is the entry point to authentication.
  {
    path: PATHS.HOME,
    element: <Navigate to={PATHS.AUTH.LOGIN} replace />,
  },
  {
    path: PATHS.AUTH.LOGIN,
    element: <LoginPage />,
  },
  {
    path: PATHS.AUTH.INTERNAL_LOGIN,
    element: <InternalLoginPage />,
  },
  {
    path: PATHS.AUTH.FORGOT_PASSWORD,
    element: <ForgotPasswordPage />,
  },
];

/** 2. Clinical Routes (Bác sĩ, Điều dưỡng, KTV Cận lâm sàng) */
const clinicalRoutes: RouteObject[] = [
  // Attach clinical pages here, e.g.:
  // { path: PATHS.CLINICAL.CONSULTATION, element: <ConsultationPage /> },
  // { path: PATHS.CLINICAL.VITALS, element: <VitalSignsPage /> },
];

/** 3. Patient Portal Routes (Cổng bệnh nhân) */
const patientRoutes: RouteObject[] = [
  { path: PATHS.PATIENT.PORTAL, element: <PatientDashboardPage /> },
];

/** 4. Admin & Governance Routes (Quản trị viên) */
const adminRoutes: RouteObject[] = [
  { path: PATHS.ADMIN.ACCOUNTS, element: <AccountsPage /> },
  // Attach admin pages here, e.g.:
  // { path: PATHS.ADMIN.DASHBOARD, element: <AdminDashboardPage /> },
];

export const router = createBrowserRouter([
  // Public Section
  ...publicRoutes,
  // Security UI previews; authentication integration is deferred.
  { path: PATHS.ACCOUNT.SECURITY, element: <AccountSecurityPage /> },
  { path: PATHS.AUTH.AUTHENTICATOR_SETUP, element: <AuthenticatorSetupPage /> },

  // Protected Clinical Section (allowed: BacSi, DieuDuong, KyThuatVienCLS)
  {
    element: (
      <ProtectedRoute
        allowedRoles={["BacSi", "DieuDuong", "KyThuatVienCLS"]}
        enabled={false}
      />
    ),
    children: clinicalRoutes,
  },

  // Protected Patient Portal Section (allowed: Patient)
  {
    element: <ProtectedRoute allowedRoles={["Patient"]} enabled={false} />,
    children: patientRoutes,
  },

  // Protected Admin Section (allowed: Admin)
  {
    element: <ProtectedRoute allowedRoles={["Admin"]} enabled={false} />,
    children: adminRoutes,
  },

  // 404 Fallback
  {
    path: "*",
    element: <Navigate to={PATHS.AUTH.LOGIN} replace />,
  },
]);

export default router;
