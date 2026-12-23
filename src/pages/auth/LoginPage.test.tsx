import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import PatientPasswordReset from "@/components/auth/PatientPasswordReset";
import { PatientRegistrationModal } from "@/components/auth/PatientRegistrationModal";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import { LoginPage } from "./LoginPage";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

describe("Patient Login & Recovery UI", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders real patient login with registration action and no demo autofill", () => {
    const authValue: AuthContextValue = {
      status: "unauthenticated",
      isAuthenticated: false,
      isLoading: false,
      user: null,
      claims: null,
      mustChangePassword: false,
      completeAuthSession: vi.fn(() => null),
      refreshSession: vi.fn(async () => null),
      logout: vi.fn(async () => {}),
    };

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/login"]}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("Cổng bệnh nhân");
    expect(html).toContain("Đăng nhập");
    expect(html).toContain("Đăng ký tài khoản");
    expect(html).toContain("Quên mật khẩu?");
    expect(html).not.toContain("Nguyễn Văn An");
    expect(html).not.toContain("hpms-patient-password-hash");
  });

  it("renders receptionist/admin temporary-password guidance without mock SMS OTP", () => {
    vi.stubGlobal("document", { body: {} });
    const html = renderToStaticMarkup(
      <PatientPasswordReset onClose={() => {}} />,
    );

    expect(html).toContain("Quầy tiếp đón");
    expect(html).toContain("Quản trị viên");
    expect(html).toContain("mật khẩu tạm thời");
    expect(html).not.toContain("Prototype");
    expect(html).not.toContain("SMS");
    expect(html).not.toContain("079123456789");
    expect(html).not.toContain("hpms-patient-password-hash");
  });

  it("renders patient registration modal with required fields and password policy hint", () => {
    vi.stubGlobal("document", { body: {} });
    const html = renderToStaticMarkup(
      <PatientRegistrationModal onClose={() => {}} onRegistered={() => {}} />,
    );

    expect(html).toContain("Đăng ký tài khoản bệnh nhân");
    expect(html).toContain("Mã bệnh nhân");
    expect(html).toContain("Số CCCD");
    expect(html).toContain("Ngày sinh");
    expect(html).toContain("Mật khẩu mới");
    expect(html).toContain("8 đến 128 ký tự");
  });
});
