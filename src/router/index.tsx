import { createBrowserRouter, Link, Navigate, type RouteObject } from "react-router-dom";
import AccountSecurityPage from "@/pages/account/AccountSecurityPage";
import AuthenticatorSetupPage from "@/pages/auth/AuthenticatorSetupPage";
import { PATHS } from "./paths";
import { ProtectedRoute } from "./ProtectedRoute";
import { AccountsPage } from "@/pages/admin/AccountsPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { TotpSetupPage } from "@/pages/auth/TotpSetupPage";
import { TotpVerifyPage } from "@/pages/auth/TotpVerifyPage";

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
  {
    path: PATHS.HOME,
    element: (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-text-primary">
        <div className="space-y-5 p-6 text-center">
          <h1 className="text-2xl font-bold font-heading">HPMS Frontend</h1>
          <Link to={PATHS.ACCOUNT.SECURITY} className="inline-flex min-h-11 items-center rounded-lg bg-brand-deep px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep">Bảo mật tài khoản</Link>
        </div>
      </div>
    ),
  },
  {
    path: PATHS.AUTH.LOGIN,
    element: <LoginPage />,
  },
  {
    path: PATHS.AUTH.FORGOT_PASSWORD,
    element: <ForgotPasswordPage />,
  },
  {
    path: PATHS.AUTH.MFA_SETUP,
    element: <TotpSetupPage />,
  },
  {
    path: PATHS.AUTH.MFA_VERIFY,
    element: <TotpVerifyPage />,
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
  // Attach patient pages here, e.g.:
  // { path: PATHS.PATIENT.PORTAL, element: <PatientDashboardPage /> },
  // { path: PATHS.PATIENT.BOOKING, element: <AppointmentBookingPage /> },
  // { path: PATHS.PATIENT.HEALTH_BOOKLET, element: <HealthBookletPage /> },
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
    element: <Navigate to="/" replace />,
  },
]);

export default router;
