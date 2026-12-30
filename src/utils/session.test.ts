import { describe, expect, it } from "vitest";
import { PATHS } from "@/router/paths";
import {
  getDashboardPathForRole,
  getLoginPathForRole,
  getPendingAuthRedirect,
  getUserInitials,
  isInternalRole,
  resolveSecurityContext,
  setPendingAuthRedirect,
} from "./session";

describe("session utils", () => {
  it("distinguishes internal staff roles from patient and unknown roles", () => {
    expect(isInternalRole("admin")).toBe(true);
    expect(isInternalRole("DOCTOR")).toBe(true);
    expect(isInternalRole("nurse")).toBe(true);
    expect(isInternalRole("PARACLINICAL_TECHNICIAN")).toBe(true);
    expect(isInternalRole("receptionist")).toBe(true);
    expect(isInternalRole("patient")).toBe(false);
    expect(isInternalRole(null)).toBe(false);
  });

  it("computes initials from single-word, multi-word, and empty names", () => {
    expect(getUserInitials("Nguyễn Văn An")).toBe("VA");
    expect(getUserInitials("Admin")).toBe("AD");
    expect(getUserInitials("")).toBe("HP");
  });

  it("maps roles to correct login and dashboard paths", () => {
    expect(getLoginPathForRole("physician")).toBe(PATHS.AUTH.INTERNAL_LOGIN);
    expect(getLoginPathForRole("patient")).toBe(PATHS.AUTH.LOGIN);
    expect(getDashboardPathForRole("ADMIN")).toBe(PATHS.DASHBOARD.ADMIN);
    expect(getDashboardPathForRole("DOCTOR")).toBe(PATHS.DASHBOARD.PHYSICIAN);
    expect(getDashboardPathForRole("NURSE")).toBe(PATHS.DASHBOARD.NURSE);
    expect(getDashboardPathForRole("PARACLINICAL_TECHNICIAN")).toBe(
      PATHS.CLINICAL.PARACLINICAL,
    );
    expect(getDashboardPathForRole("RECEPTIONIST")).toBe(
      PATHS.DASHBOARD.RECEPTIONIST,
    );
    expect(getDashboardPathForRole("PATIENT")).toBe(PATHS.PATIENT.PORTAL);
  });

  it("resolves security context for active staff, active patient, and fallbacks", () => {
    const staffCtx = resolveSecurityContext({
      id: "doctor_john",
      name: "Dr. John Doe",
      role: "physician",
      department: "Khoa Nội trú",
    });
    expect(staffCtx.hasActiveSession).toBe(true);
    expect(staffCtx.isPatient).toBe(false);
    expect(staffCtx.roleLabel).toBe("Bác sĩ");
    expect(staffCtx.initials).toBe("JD");

    const patientFallback = resolveSecurityContext(null, undefined, true);
    expect(patientFallback.hasActiveSession).toBe(false);
    expect(patientFallback.isPatient).toBe(true);
    expect(patientFallback.roleLabel).toBe("Bệnh nhân");
  });

  it("stores and clears pending auth redirect", () => {
    setPendingAuthRedirect({
      to: PATHS.AUTH.LOGIN,
      passwordChangedNotice: "Đã đổi mật khẩu",
    });
    expect(getPendingAuthRedirect()).toEqual({
      to: PATHS.AUTH.LOGIN,
      passwordChangedNotice: "Đã đổi mật khẩu",
    });
    setPendingAuthRedirect(null);
    expect(getPendingAuthRedirect()).toBeNull();
  });
});
