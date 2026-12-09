import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewRecoveryCodesModal } from "@/components/auth/RecoveryCodesModals";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import AccountSecurityPage from "./AccountSecurityPage";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const FORBIDDEN_DEMO_STRINGS = [
  "6/8",
  "DEMO-AAAAAA",
  "HPMS-DEMO-NOT-A-REAL-KEY",
  "doctor.demo",
  "/auth/authenticator",
  "Tài khoản bác sĩ không được phép",
];

function renderAccountSecurity(
  role: AuthContextValue["user"] extends infer U
    ? U extends { role: infer R }
      ? R
      : never
    : never,
  backendRole: "DOCTOR" | "ADMIN" | "PATIENT",
): string {
  const authValue: AuthContextValue = {
    status: "authenticated",
    isAuthenticated: true,
    isLoading: false,
    user: {
      id: "usr-real-101",
      name: "bs.minh",
      role,
      department: "KHOA_NOI",
    },
    claims: {
      sub: "usr-real-101",
      exp: Math.floor(Date.now() / 1000) + 900,
      token_type: "access",
      role: backendRole,
      khoaPhongIds: ["KHOA_NOI", "CAP_CUU"],
    },
    mustChangePassword: false,
    completeAuthSession: vi.fn(() => null),
    refreshSession: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
  };

  return renderToStaticMarkup(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={["/account/security"]}>
        <AccountSecurityPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("AccountSecurityPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("allows physicians to regenerate recovery codes and change password without demo placeholders", () => {
    const html = renderAccountSecurity("physician", "DOCTOR");

    expect(html).toContain("bs.minh");
    expect(html).toContain("usr-real-101");
    expect(html).toContain("KHOA_NOI, CAP_CUU");
    expect(html).toContain("Tạo lại mã khôi phục");
    expect(html).toContain("Đổi mật khẩu");

    for (const forbidden of FORBIDDEN_DEMO_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });

  it("renders all 8 one-time recovery codes without prototype warnings", () => {
    vi.stubGlobal("document", { body: {} });
    const codes = [
      "ABCD234567",
      "EFGH234567",
      "JKLM234567",
      "NPQR234567",
      "STUV234567",
      "WXYZ234567",
      "ABCD345678",
      "EFGH345678",
    ];
    const html = renderToStaticMarkup(
      <NewRecoveryCodesModal
        codes={codes}
        username="bs.minh"
        onDone={() => {}}
      />,
    );

    for (const code of codes) {
      expect(html).toContain(code);
    }
    expect(html).toContain("chỉ hiển thị một lần duy nhất");
    expect(html).not.toContain("Prototype");
  });
});
