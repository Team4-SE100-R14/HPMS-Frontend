import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import { PATHS } from "@/router/paths";
import { setPendingAuthRedirect } from "@/utils/session";
import { ProtectedRoute } from "./ProtectedRoute";

const capturedNavigates: Array<{ to: string; state?: unknown; replace?: boolean }> =
  [];

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    Navigate: (props: { to: string; state?: unknown; replace?: boolean }) => {
      capturedNavigates.push({
        to: props.to,
        state: props.state,
        replace: props.replace,
      });
      return null;
    },
  };
});

describe("ProtectedRoute", () => {
  afterEach(() => {
    capturedNavigates.length = 0;
    setPendingAuthRedirect(null);
  });

  it("blocks protected content and renders ForcePasswordChangeView when mustChangePassword is true", () => {
    const authValue: AuthContextValue = {
      status: "authenticated",
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: "usr-temp-1",
        name: "bs.temp",
        role: "physician",
      },
      claims: {
        sub: "usr-temp-1",
        exp: Math.floor(Date.now() / 1000) + 900,
        token_type: "access",
        role: "DOCTOR",
        pwd_change_required: true,
      },
      mustChangePassword: true,
      completeAuthSession: vi.fn(() => null),
      refreshSession: vi.fn(async () => null),
      logout: vi.fn(async () => {}),
    };

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/clinical"]}>
          <ProtectedRoute allowedRoles={["BacSi"]} enabled>
            <div>SECRET_CLINICAL_WORKSPACE</div>
          </ProtectedRoute>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("Bắt buộc đổi mật khẩu");
    expect(html).toContain("Đăng xuất");
    expect(html).not.toContain("SECRET_CLINICAL_WORKSPACE");
  });

  it("preserves internal login target and passwordChangedNotice on /account/security after session clear", () => {
    setPendingAuthRedirect({
      to: PATHS.AUTH.INTERNAL_LOGIN,
      passwordChangedNotice:
        "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.",
    });

    const unauthenticatedValue: AuthContextValue = {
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

    renderToStaticMarkup(
      <AuthContext.Provider value={unauthenticatedValue}>
        <MemoryRouter initialEntries={[PATHS.ACCOUNT.SECURITY]}>
          <ProtectedRoute enabled>
            <div>SECURITY_PAGE</div>
          </ProtectedRoute>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(capturedNavigates).toEqual([
      {
        to: PATHS.AUTH.INTERNAL_LOGIN,
        replace: true,
        state: {
          passwordChangedNotice:
            "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.",
        },
      },
    ]);
  });
});
