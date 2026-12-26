import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import { PATHS } from "@/router/paths";
import { LandingPortalPage } from "./LandingPortalPage";

function buildAuthValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    status: "unauthenticated",
    isAuthenticated: false,
    isLoading: false,
    user: null,
    claims: null,
    mustChangePassword: false,
    completeAuthSession: vi.fn(() => null),
    refreshSession: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("LandingPortalPage", () => {
  it("renders exactly two login links in the top bar and none elsewhere", () => {
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={buildAuthValue()}>
        <MemoryRouter initialEntries={["/"]}>
          <LandingPortalPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("HPMS");
    expect(html).toContain("Đăng nhập bệnh nhân");
    expect(html).toContain("Đăng nhập nhân viên");
    expect(html).toContain("<img");
    expect(html.match(/href="\/login"/g)).toHaveLength(1);
    expect(html.match(/href="\/internal\/login"/g)).toHaveLength(1);
  });

  it("renders a workspace shortcut when already authenticated", () => {
    const html = renderToStaticMarkup(
      <AuthContext.Provider
        value={buildAuthValue({
          status: "authenticated",
          isAuthenticated: true,
          user: {
            id: "usr_admin_001",
            name: "System Administrator",
            role: "admin",
          },
        })}
      >
        <MemoryRouter initialEntries={["/"]}>
          <LandingPortalPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("Vào không gian làm việc");
    expect(html).toContain(`href="${PATHS.DASHBOARD.ADMIN}"`);
  });
});
