import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import AccountSecurityPage from "@/pages/account/AccountSecurityPage";
import AuthenticatorSetupPage from "@/pages/auth/AuthenticatorSetupPage";
import { PATHS } from "./paths";
import { ProtectedRoute } from "./ProtectedRoute";
import { AccountsPage } from "@/pages/admin/AccountsPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import AdminDashboardPage from "@/pages/dashboard/AdminDashboardPage";
import PhysicianDashboardPage from "@/pages/dashboard/PhysicianDashboardPage";
import NurseDashboardPage from "@/pages/dashboard/NurseDashboardPage";
import ParaclinicalTechDashboardPage from "@/pages/dashboard/ParaclinicalTechDashboardPage";
import ReceptionistDashboardPage from "@/pages/dashboard/ReceptionistDashboardPage";
import PatientDashboardPage from "@/pages/dashboard/PatientDashboardPage";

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
    path: PATHS.AUTH.FORGOT_PASSWORD,
    element: <ForgotPasswordPage />,
  },
];

/** 2. Clinical Routes (Bác sĩ, Điều dưỡng, KTV Cận lâm sàng) */
/** 3. Patient Portal Routes (Cổng bệnh nhân) */
const patientRoutes: RouteObject[] = [
  { path: PATHS.DASHBOARD.PATIENT, element: <PatientDashboardPage /> },
];

/** 4. Admin & Governance Routes (Quản trị viên) */
const adminRoutes: RouteObject[] = [
  { path: PATHS.DASHBOARD.ADMIN, element: <AdminDashboardPage /> },
  { path: PATHS.ADMIN.ACCOUNTS, element: <AccountsPage /> },
  // Attach admin pages here, e.g.:
  // { path: PATHS.ADMIN.DASHBOARD, element: <AdminDashboardPage /> },
];

export const router = createBrowserRouter([
  // Public Section
  ...publicRoutes,
  // Security UI previews; authentication integration is deferred.
  {
    element: <ProtectedRoute enabled />,
    children: [{ path: PATHS.ACCOUNT.SECURITY, element: <AccountSecurityPage /> }],
  },
  {
    element: (
      <ProtectedRoute
        allowedRoles={[
          "Admin",
          "DieuDuong",
          "KyThuatVienCLS",
          "NhanVienTiepDon",
          "Patient",
        ]}
        enabled
      />
    ),
    children: [
      {
        path: PATHS.AUTH.AUTHENTICATOR_SETUP,
        element: <AuthenticatorSetupPage />,
      },
    ],
  },

  // Protected role workspaces
  {
    element: <ProtectedRoute allowedRoles={["BacSi"]} enabled />,
    children: [
      { path: PATHS.DASHBOARD.PHYSICIAN, element: <PhysicianDashboardPage /> },
    ],
  },
  {
    element: <ProtectedRoute allowedRoles={["DieuDuong"]} enabled />,
    children: [{ path: PATHS.DASHBOARD.NURSE, element: <NurseDashboardPage /> }],
  },
  {
    element: <ProtectedRoute allowedRoles={["KyThuatVienCLS"]} enabled />,
    children: [
      {
        path: PATHS.DASHBOARD.PARACLINICAL_TECH,
        element: <ParaclinicalTechDashboardPage />,
      },
    ],
  },

  // Protected Patient Portal Section (allowed: Patient)
  {
    element:     <ProtectedRoute allowedRoles={["Patient"]} enabled />,
    children: patientRoutes,
  },

  // Protected Admin Section (allowed: Admin)
  {
    element:     <ProtectedRoute allowedRoles={["Admin"]} enabled />,
    children: adminRoutes,
  },
  {
    element: <ProtectedRoute allowedRoles={["NhanVienTiepDon"]} enabled />,
    children: [
      { path: PATHS.DASHBOARD.RECEPTIONIST, element: <ReceptionistDashboardPage /> },
    ],
  },

  // 404 Fallback
  {
    path: "*",
    element: <Navigate to={PATHS.AUTH.LOGIN} replace />,
  },
]);

export default router;
