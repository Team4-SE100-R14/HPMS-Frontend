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
import { StaffMfaPage } from "@/pages/admin/StaffMfaPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { InternalLoginPage } from "@/pages/auth/InternalLoginPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import AdminDashboardPage from "@/pages/dashboard/AdminDashboardPage";
import NurseDashboardPage from "@/pages/dashboard/NurseDashboardPage";
import PhysicianDashboardPage from "@/pages/dashboard/PhysicianDashboardPage";
import ReceptionistDashboardPage from "@/pages/dashboard/ReceptionistDashboardPage";
import PatientDashboardPage from "@/pages/patient/PatientDashboardPage";
import ParaclinicalTechPage from "@/pages/clinical/ParaclinicalTechPage";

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

/** 3. Patient Portal Routes (Cổng bệnh nhân) */
const patientRoutes: RouteObject[] = [
  { path: PATHS.PATIENT.PORTAL, element: <PatientDashboardPage /> },
];

/** 4. Admin & Governance Routes (Quản trị viên) */
const adminRoutes: RouteObject[] = [
  { path: PATHS.DASHBOARD.ADMIN, element: <AdminDashboardPage /> },
  { path: PATHS.ADMIN.ACCOUNTS, element: <AccountsPage /> },
  { path: PATHS.ADMIN.STAFF_MFA, element: <StaffMfaPage /> },
];

export const router = createBrowserRouter([
  // Public Section
  ...publicRoutes,

  // Protected Account Security & MFA Setup
  {
    element: <ProtectedRoute enabled />,
    children: [
      { path: PATHS.ACCOUNT.SECURITY, element: <AccountSecurityPage /> },
    ],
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
      {
        path: PATHS.CLINICAL.CONSULTATION,
        element: <PhysicianDashboardPage />,
      },
    ],
  },
  {
    element: <ProtectedRoute allowedRoles={["DieuDuong"]} enabled />,
    children: [
      { path: PATHS.DASHBOARD.NURSE, element: <NurseDashboardPage /> },
      {
        path: PATHS.CLINICAL.VITALS,
        element: (
          <NurseDashboardPage
            initialWorkspace="inpatient"
            initialInpatientTab="beds"
          />
        ),
      },
      {
        path: PATHS.CLINICAL.EMERGENCY_ALERTS,
        element: (
          <NurseDashboardPage
            initialWorkspace="inpatient"
            initialInpatientTab="alerts"
          />
        ),
      },
    ],
  },
  {
    element: <ProtectedRoute allowedRoles={["KyThuatVienCLS"]} enabled />,
    children: [
      { path: PATHS.CLINICAL.PARACLINICAL, element: <ParaclinicalTechPage /> },
      {
        path: PATHS.DASHBOARD.PARACLINICAL_TECH,
        element: <Navigate to={PATHS.CLINICAL.PARACLINICAL} replace />,
      },
    ],
  },

  // Protected Patient Portal Section (allowed: Patient)
  {
    element: <ProtectedRoute allowedRoles={["Patient"]} enabled />,
    children: patientRoutes,
  },

  // Protected Admin Section (allowed: Admin)
  {
    element: <ProtectedRoute allowedRoles={["Admin"]} enabled />,
    children: adminRoutes,
  },
  {
    element: <ProtectedRoute allowedRoles={["NhanVienTiepDon"]} enabled />,
    children: [
      {
        path: PATHS.DASHBOARD.RECEPTIONIST,
        element: <ReceptionistDashboardPage />,
      },
    ],
  },

  // 404 Fallback
  {
    path: "*",
    element: <Navigate to={PATHS.AUTH.LOGIN} replace />,
  },
]);

export default router;
