import {
  createBrowserRouter,
  Link,
  Navigate,
  type RouteObject,
} from "react-router-dom";
import AccountSecurityPage from "@/pages/account/AccountSecurityPage";
import AuthenticatorSetupPage from "@/pages/auth/AuthenticatorSetupPage";
import { PATHS } from "./paths";
import { ProtectedRoute } from "./ProtectedRoute";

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
          <Link
            to={PATHS.ACCOUNT.SECURITY}
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-deep px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
          >
            Bảo mật tài khoản
          </Link>
        </div>
      </div>
    ),
  },
  {
    path: PATHS.AUTH.LOGIN,
    element: (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-text-primary">
        <div className="max-w-md space-y-5 p-6 text-center">
          <h1 className="text-xl font-semibold font-heading">Đăng nhập</h1>
          <p className="text-sm text-text-muted">
            Giao diện đăng nhập chưa được tích hợp. Bạn có thể xem trước bước
            thiết lập Authenticator.
          </p>
          <Link
            to={PATHS.AUTH.AUTHENTICATOR_SETUP}
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-deep px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
          >
            Xem thiết lập Authenticator
          </Link>
          <Link
            to={PATHS.ACCOUNT.SECURITY}
            className="block rounded text-sm font-semibold text-brand-deep focus-visible:outline-2 focus-visible:outline-brand-deep"
          >
            Bảo mật tài khoản
          </Link>
        </div>
      </div>
    ),
  },
];

// Presentation-only routes for issue #3; authentication integration is deferred.
const securityPreviewRoutes: RouteObject[] = [
  { path: PATHS.ACCOUNT.SECURITY, element: <AccountSecurityPage /> },
  { path: PATHS.AUTH.AUTHENTICATOR_SETUP, element: <AuthenticatorSetupPage /> },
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
  // Attach admin pages here, e.g.:
  // { path: PATHS.ADMIN.DASHBOARD, element: <AdminDashboardPage /> },
];

export const router = createBrowserRouter([
  // Public Section
  ...publicRoutes,
  ...securityPreviewRoutes,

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
