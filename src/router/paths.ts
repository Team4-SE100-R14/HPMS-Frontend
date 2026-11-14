/**
 * Centralized Route Paths
 * Grouped by domain for type-safe autocomplete across the codebase.
 */
export const PATHS = {
  HOME: "/",

  AUTH: {
    LOGIN: "/login",
    AUTHENTICATOR_SETUP: "/auth/authenticator/setup",
    FORGOT_PASSWORD: "/forgot-password",
    /** First-login TOTP enrollment (scan QR + confirm code + recovery codes). */
    MFA_SETUP: "/mfa/setup",
    /** Step 2 of the login flow for accounts that already enrolled a device. */
    MFA_VERIFY: "/mfa/verify",
  },

  ACCOUNT: {
    SECURITY: "/account/security",
  },

  // Clinical Examination & Inpatient Modules (Bác sĩ, Điều dưỡng, Cận lâm sàng)
  CLINICAL: {
    CONSULTATION: "/clinical/consultation",
    VITALS: "/clinical/vitals",
    EMERGENCY_ALERTS: "/clinical/alerts",
    PRESCRIPTION: "/clinical/prescription",
    PARACLINICAL: "/clinical/paraclinical",
  },

  // Patient Self-Service Web Portal (Bệnh nhân)
  PATIENT: {
    PORTAL: "/patient",
    BOOKING: "/patient/booking",
    RESULTS: "/patient/results",
    HEALTH_BOOKLET: "/patient/health-booklet",
  },

  // Hospital Administration & Operations (Quản trị viên)
  ADMIN: {
    DASHBOARD: "/admin",
    OPERATIONS: "/admin/operations",
    /** Account provisioning, directory and admin-only password reset. */
    ACCOUNTS: "/admin/accounts",
  },
} as const;

export type AppPaths = typeof PATHS;
