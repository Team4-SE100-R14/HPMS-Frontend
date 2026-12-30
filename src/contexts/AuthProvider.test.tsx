// @vitest-environment jsdom
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services/authService";
import * as authSession from "@/services/authSession";
import * as tokenStore from "@/services/tokenStore";
import { AuthProvider } from "./AuthProvider";

vi.mock("@/components/security/WorkstationLockOverlay", () => ({
  default: () => null,
}));

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeJwt(expOffsetSec = 900, sub = "usr-doc-1", role = "DOCTOR"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role,
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
    }),
  );
  return `${header}.${payload}.sig`;
}

describe("AuthProvider", () => {
  beforeEach(() => {
    tokenStore.resetTokenStoreForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    tokenStore.resetTokenStoreForTests();
  });

  it("bootstraps when no access token exists and transitions to unauthenticated", async () => {
    vi.spyOn(tokenStore, "bootstrapSessionOnce").mockResolvedValue(null);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => {
      expect(result.current.status).toBe("unauthenticated");
    });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it("hydrates current account profile, completes auth session, refreshes, and logs out", async () => {
    vi.spyOn(tokenStore, "bootstrapSessionOnce").mockResolvedValue(null);
    const getMeSpy = vi
      .spyOn(authService, "getCurrentAccount")
      .mockResolvedValue({
        username: "doctor_john",
        fullName: "BS. Johnathan Doe",
        role: "DOCTOR",
        departments: [{ code: "DEP_OUTPATIENT", name: "Khoa Khám bệnh" }],
        avatarUrl: "https://cdn.example/avatar.png",
        mfaEnabled: true,
      });
    const refreshSpy = vi
      .spyOn(tokenStore, "runSingleFlightRefresh")
      .mockResolvedValue("next-token");
    const logoutSpy = vi
      .spyOn(authSession, "confirmServerLogout")
      .mockResolvedValue(undefined);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => {
      expect(result.current.status).toBe("unauthenticated");
    });

    const jwt = makeJwt(900);
    act(() => {
      result.current.completeAuthSession(
        {
          accessToken: jwt,
          tokenType: "Bearer",
          expiresInSeconds: 900,
          role: "DOCTOR",
          recoveryCodes: null,
          mustChangePassword: false,
        },
        "Dr. John",
      );
    });

    expect(result.current.status).toBe("authenticated");
    expect(result.current.isAuthenticated).toBe(true);

    await waitFor(() => {
      expect(getMeSpy).toHaveBeenCalledTimes(1);
    });

    const refreshed = await result.current.refreshSession();
    expect(refreshed).toBe("next-token");
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.logout({ allDevices: true });
    });
    expect(logoutSpy).toHaveBeenCalledWith({ allDevices: true });
  });

  it("shows error toast and rethrows when server logout confirmation fails", async () => {
    vi.spyOn(tokenStore, "bootstrapSessionOnce").mockResolvedValue(null);
    vi.spyOn(authSession, "confirmServerLogout").mockRejectedValue(
      new Error("Mất kết nối máy chủ"),
    );

    let capturedLogout: (() => Promise<void>) | null = null;
    function Consumer() {
      const { logout } = useAuth();
      capturedLogout = () => logout();
      return <div>consumer</div>;
    }

    const { findByText } = render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );

    await act(async () => {
      await expect(capturedLogout?.()).rejects.toThrow("Mất kết nối máy chủ");
    });

    expect(
      await findByText(/không thể xác nhận thu hồi với máy chủ/i),
    ).toBeTruthy();
  });

  it("proactively refreshes before expiry and clears session when refresh returns null", async () => {
    vi.useFakeTimers();
    const jwt = makeJwt(65);
    tokenStore.setSession(jwt, "Dr. John");

    vi.spyOn(authService, "getCurrentAccount").mockRejectedValue(
      new Error("ignored"),
    );
    const refreshSpy = vi
      .spyOn(tokenStore, "runSingleFlightRefresh")
      .mockResolvedValue(null);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    expect(result.current.status).toBe("authenticated");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("unauthenticated");
  });

  it("throws when useAuth is called outside AuthProvider", () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      "useAuth must be used within an AuthProvider",
    );
  });
});
