import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import StaffMfaPage from "./StaffMfaPage";

const FORBIDDEN_DEMO_STRINGS = [
  "BS. Trần Minh Khoa",
  "NV-26-004",
  "dat.nguyen",
  "Trần Thị Quản Lý",
  "/8 mã còn lại",
];

describe("StaffMfaPage", () => {
  it("renders without hardcoded DEMO_USERS staff accounts", () => {
    const authValue: AuthContextValue = {
      status: "authenticated",
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: "usr_admin_001",
        name: "Quản trị viên hệ thống",
        role: "admin",
      },
      claims: {
        sub: "usr_admin_001",
        exp: Math.floor(Date.now() / 1000) + 900,
        token_type: "access",
        role: "ADMIN",
      },
      mustChangePassword: false,
      completeAuthSession: vi.fn(() => null),
      refreshSession: vi.fn(async () => null),
      logout: vi.fn(async () => {}),
    };

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/admin/staff-mfa"]}>
          <StaffMfaPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("Đặt lại MFA nhân viên");
    for (const forbidden of FORBIDDEN_DEMO_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });
});

