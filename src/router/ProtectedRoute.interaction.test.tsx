// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import { authService } from "@/services/authService";
import * as tokenStore from "@/services/tokenStore";
import { setPendingAuthRedirect } from "@/utils/session";
import { ProtectedRoute } from "./ProtectedRoute";

function makeAuthValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    status: "authenticated",
    isAuthenticated: true,
    isLoading: false,
    user: { id: "usr-1", name: "Dr. John", role: "physician" },
    claims: {
      sub: "usr-1",
      exp: Math.floor(Date.now() / 1000) + 900,
      token_type: "access",
      role: "DOCTOR",
      pwd_change_required: false,
    },
    mustChangePassword: false,
    completeAuthSession: vi.fn(() => null),
    refreshSession: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("ProtectedRoute interactive flows", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setPendingAuthRedirect(null);
  });

  it("renders children directly when enabled is false and loading view when status is loading", () => {
    const authValue = makeAuthValue({
      status: "loading",
      isAuthenticated: false,
      isLoading: true,
      user: null,
      claims: null,
    });

    const { rerender } = render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/clinical"]}>
          <ProtectedRoute enabled={false}>
            <div>OPEN_CONTENT</div>
          </ProtectedRoute>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("OPEN_CONTENT")).toBeTruthy();

    rerender(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/clinical"]}>
          <ProtectedRoute enabled>
            <div>SECRET_CONTENT</div>
          </ProtectedRoute>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("Đang khôi phục phiên đăng nhập…")).toBeTruthy();
    expect(screen.queryByText("SECRET_CONTENT")).toBeNull();
  });

  it("redirects unauthenticated patient routes to /login and disallowed roles to their own dashboard", () => {
    const unauth = makeAuthValue({
      status: "unauthenticated",
      isAuthenticated: false,
      user: null,
      claims: null,
    });

    const { unmount } = render(
      <AuthContext.Provider value={unauth}>
        <MemoryRouter initialEntries={["/patient"]}>
          <Routes>
            <Route
              path="/patient"
              element={
                <ProtectedRoute enabled>
                  <div>PATIENT_SECRET</div>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>PATIENT_LOGIN_PAGE</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("PATIENT_LOGIN_PAGE")).toBeTruthy();
    unmount();

    const nurseAuth = makeAuthValue({
      user: { id: "usr-nurse", name: "Nurse Mary", role: "nurse" },
      claims: {
        sub: "usr-nurse",
        exp: Math.floor(Date.now() / 1000) + 900,
        token_type: "access",
        role: "NURSE",
      },
    });

    render(
      <AuthContext.Provider value={nurseAuth}>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={["Admin"]} enabled>
                  <div>ADMIN_ONLY</div>
                </ProtectedRoute>
              }
            />
            <Route path="/nurse" element={<div>NURSE_DASHBOARD</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("NURSE_DASHBOARD")).toBeTruthy();
  });

  it("renders protected Outlet when role is permitted", () => {
    const docAuth = makeAuthValue();
    render(
      <AuthContext.Provider value={docAuth}>
        <MemoryRouter initialEntries={["/clinical"]}>
          <Routes>
            <Route
              element={<ProtectedRoute allowedRoles={["BacSi"]} enabled />}
            >
              <Route path="/clinical" element={<div>CLINICAL_OUTLET</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("CLINICAL_OUTLET")).toBeTruthy();
  });

  it("validates, submits, handles API error, and supports logout in ForcePasswordChangeView", async () => {
    const logoutMock = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("Logout failed"))
      .mockResolvedValueOnce(undefined);
    const changePwdSpy = vi
      .spyOn(authService, "changePassword")
      .mockRejectedValueOnce(new Error("Sai mật khẩu tạm"))
      .mockResolvedValueOnce(undefined);
    const clearSpy = vi
      .spyOn(tokenStore, "clearSession")
      .mockImplementation(() => {});

    const forcedAuth = makeAuthValue({
      mustChangePassword: true,
      logout: logoutMock,
    });

    render(
      <AuthContext.Provider value={forcedAuth}>
        <MemoryRouter initialEntries={["/clinical"]}>
          <Routes>
            <Route
              path="/clinical"
              element={
                <ProtectedRoute allowedRoles={["BacSi"]} enabled>
                  <div>HIDDEN</div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/internal/login"
              element={<div>INTERNAL_LOGIN_DEST</div>}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const currentInput = screen.getByLabelText(/Mật khẩu hiện tại/i);
    const newInput = screen.getByLabelText(/^Mật khẩu mới/i);
    const confirmInput = screen.getByLabelText(/Xác nhận mật khẩu mới/i);
    const submitBtn = screen.getByRole("button", { name: "Đổi mật khẩu" });

    // Validation error (mismatch)
    fireEvent.change(currentInput, { target: { value: "Temp@123" } });
    fireEvent.change(newInput, { target: { value: "Strong@123" } });
    fireEvent.change(confirmInput, { target: { value: "Mismatch@123" } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(changePwdSpy).not.toHaveBeenCalled();

    // API failure
    fireEvent.change(confirmInput, { target: { value: "Strong@123" } });
    fireEvent.click(submitBtn);
    expect(await screen.findByText(/Sai mật khẩu tạm/i)).toBeTruthy();

    // Logout failure shows error
    fireEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    expect(await screen.findByText(/Logout failed/i)).toBeTruthy();

    // Successful password change clears session and navigates to login
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalledWith({ broadcast: true });
      expect(screen.getByText("INTERNAL_LOGIN_DEST")).toBeTruthy();
    });
  });

  it("navigates to login when ForcePasswordChangeView logout succeeds", async () => {
    const logoutMock = vi.fn(async () => {});
    const forcedAuth = makeAuthValue({
      mustChangePassword: true,
      logout: logoutMock,
    });

    render(
      <AuthContext.Provider value={forcedAuth}>
        <MemoryRouter initialEntries={["/clinical"]}>
          <Routes>
            <Route
              path="/clinical"
              element={
                <ProtectedRoute allowedRoles={["BacSi"]} enabled>
                  <div>HIDDEN</div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/internal/login"
              element={<div>LOGGED_OUT_LOGIN</div>}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText("LOGGED_OUT_LOGIN")).toBeTruthy();
    });
  });
});
