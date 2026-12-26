import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminMfaResetModal from "./AdminMfaResetModal";
import IdentityManagement from "./IdentityManagement";
import StaffProfileModal from "./StaffProfileModal";
import TemporaryPasswordModal from "./TemporaryPasswordModal";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const FORBIDDEN_DEMO_STRINGS = [
  "Trần Thị Quản Lý",
  "BS. Trần Minh Khoa",
  "NV-26-004",
  "AD001",
  "HPMS@",
  "dat.nguyen",
];

describe("IdentityManagement", () => {
  it("renders staff management tab without any hardcoded demo accounts", () => {
    const html = renderToStaticMarkup(
      <IdentityManagement
        currentUser={{ id: "usr_admin_001", name: "Admin", role: "admin" }}
        initialTab="staff"
      />,
    );

    expect(html).toContain("Tài khoản nhân viên");
    expect(html).toContain("Tài khoản bệnh nhân");
    expect(html).toContain("Cấp tài khoản nhân viên");

    for (const forbidden of FORBIDDEN_DEMO_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });

  it("renders patient account list panel with search and status filter when initialTab is patient", () => {
    const html = renderToStaticMarkup(
      <IdentityManagement
        currentUser={{ id: "usr_admin_001", name: "Admin", role: "admin" }}
        initialTab="patient"
      />,
    );

    expect(html).toContain("Tài khoản bệnh nhân");
    expect(html).toContain("Tìm kiếm bệnh nhân");
    expect(html).toContain("Trạng thái tài khoản");
    expect(html).toContain("Chưa có tài khoản");
  });
});

describe("TemporaryPasswordModal", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders backend-provided temporary password verbatim with one-time warning and copy button", () => {
    const html = renderToStaticMarkup(
      <TemporaryPasswordModal
        title="Mật khẩu tạm thời mới"
        accountCode="NV-26-0001"
        accountLabel="Mã nhân viên"
        fullName="BS. Nguyễn Văn Minh"
        temporaryPassword="Srv!TempPass8421"
        onClose={vi.fn()}
      />,
    );

    expect(html).toContain("Srv!TempPass8421");
    expect(html).toContain("NV-26-0001");
    expect(html).toContain("chỉ hiển thị duy nhất một lần");
    expect(html).toContain("Sao chép mật khẩu");
  });
});

describe("AdminMfaResetModal", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders real MFA enrollment state and recovery count without prototype disclaimer", () => {
    const html = renderToStaticMarkup(
      <AdminMfaResetModal
        actor={{ id: "usr_admin_001", name: "Admin", role: "admin" }}
        target={{
          type: "staff",
          code: "NV-26-0001",
          fullName: "BS. Nguyễn Văn Minh",
          subtitle: "Phòng khám Ngoại trú",
          mfaEnrolled: true,
          recoveryCodesRemaining: 5,
        }}
        onClose={vi.fn()}
        onConfirm={vi.fn(async () => {})}
      />,
    );

    expect(html).toContain("NV-26-0001");
    expect(html).toContain("Đã thiết lập");
    expect(html).toContain("5 mã khôi phục còn lại");
    expect(html).not.toContain("Prototype chấm dứt các phiên");
    expect(html).not.toContain("/8");
  });
});

describe("StaffProfileModal", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders optional department label for ADMIN without assigned departments and locks inputs during initial load", () => {
    const html = renderToStaticMarkup(
      <StaffProfileModal
        staffId="stf_admin_001"
        initialAccount={{
          staffId: "stf_admin_001",
          fullName: "Quản trị viên Hệ thống",
          dateOfBirth: "1990-01-01",
          gender: "MALE",
          address: "227 Nguyễn Văn Cừ, Q.5, TP.HCM",
          phoneNumberMasked: "*******999",
          citizenIdMasked: "********1234",
          role: "ADMIN",
          departmentCodes: [],
          status: "ACTIVE",
          mustChangePassword: false,
          mfaEnrolled: true,
          recoveryCodesRemaining: 8,
          lastLoginAt: null,
          createdAt: "2026-01-01T00:00:00Z",
        }}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    );

    expect(html).toContain("stf_admin_001");
    expect(html).toContain("(tùy chọn)");
    expect(html).toContain("Đang đồng bộ dữ liệu mới nhất");
    expect(html).toContain("disabled");
  });
});

