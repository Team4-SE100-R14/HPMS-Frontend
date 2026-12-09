import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import { authService, clearMfaSetupCache } from "./authService";
import {
  registerRefreshHandler,
  resetTokenStoreForTests,
  setOnSessionExpired,
  setSession,
} from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAccessJwt(sub: string): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "DOCTOR",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

describe("authService.beginMfaSetup", () => {
  beforeEach(() => {
    clearMfaSetupCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearMfaSetupCache();
  });

  it("deduplicates concurrent beginMfaSetup calls for the same mfaToken (StrictMode safe)", async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            status: 200,
            success: true,
            data: {
              secret: "JBSWY3DPEHPK3PXP",
              otpAuthUri: "otpauth://totp/HPMS:admin?secret=JBSWY3DPEHPK3PXP",
              expiresInSeconds: 600,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([
      authService.beginMfaSetup("mfa-token-1"),
      authService.beginMfaSetup("mfa-token-1"),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.secret).toBe("JBSWY3DPEHPK3PXP");
    expect(second).toEqual(first);
  });

  it("evicts cached entry when beginMfaSetup fails so retry succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 500,
            success: false,
            errorCode: "SYS_001",
            message: "Lỗi tạm thời",
          }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 200,
            success: true,
            data: {
              secret: "NEWSECRET1234567",
              otpAuthUri: "otpauth://totp/HPMS:admin?secret=NEWSECRET1234567",
              expiresInSeconds: 600,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(authService.beginMfaSetup("mfa-token-2")).rejects.toThrow(
      "Lỗi tạm thời",
    );

    const retried = await authService.beginMfaSetup("mfa-token-2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(retried.secret).toBe("NEWSECRET1234567");
  });
});

describe("authService.regenerateRecoveryCodes", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("posts TOTP step-up payload without recoveryCode field", async () => {
    setSession(makeAccessJwt("usr-doc-1"));
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          success: true,
          data: {
            recoveryCodes: [
              "ABCD234567",
              "EFGH234567",
              "JKLM234567",
              "NPQR234567",
              "STUV234567",
              "WXYZ234567",
              "ABCD345678",
              "EFGH345678",
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await authService.regenerateRecoveryCodes({
      currentPassword: "OldPassword!1",
      code: "123456",
    });

    expect(res.recoveryCodes).toHaveLength(8);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/mfa/recovery-codes/regenerate");
    expect(JSON.parse(String(init.body))).toEqual({
      currentPassword: "OldPassword!1",
      code: "123456",
    });
  });

  it("posts recoveryCode step-up payload without code field", async () => {
    setSession(makeAccessJwt("usr-doc-2"));
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          success: true,
          data: { recoveryCodes: ["AAAA222233"] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await authService.regenerateRecoveryCodes({
      currentPassword: "OldPassword!1",
      recoveryCode: "ZZZZ999988",
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      currentPassword: "OldPassword!1",
      recoveryCode: "ZZZZ999988",
    });
  });

  it("does not refresh or retry on 401 AUTH_001 step-up failure", async () => {
    setSession(makeAccessJwt("usr-doc-3"));
    const refreshSpy = vi.fn(async () => makeAccessJwt("usr-doc-3"));
    registerRefreshHandler(refreshSpy);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 401,
          success: false,
          errorCode: "AUTH_001",
          message: "Thông tin đăng nhập không hợp lệ",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      authService.regenerateRecoveryCodes({
        currentPassword: "WrongPassword!1",
        code: "123456",
      }),
    ).rejects.toMatchObject({
      status: 401,
      errorCode: "AUTH_001",
    } satisfies Partial<ApiError>);

    expect(refreshSpy).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes once and retries on 401 SYS_008 expired access token", async () => {
    setSession(makeAccessJwt("usr-doc-4"));
    const newToken = makeAccessJwt("usr-doc-4");
    const refreshSpy = vi.fn(async () => {
      setSession(newToken);
      return newToken;
    });
    registerRefreshHandler(refreshSpy);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 401,
            success: false,
            errorCode: "SYS_008",
            message: "Phiên làm việc đã hết hạn",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 200,
            success: true,
            data: { recoveryCodes: ["NEWCODE123"] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await authService.regenerateRecoveryCodes({
      currentPassword: "CurrentPassword!1",
      code: "654321",
    });

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.recoveryCodes).toEqual(["NEWCODE123"]);
  });

  it("clears session and notifies expiry when refresh fails after 401 SYS_008", async () => {
    setSession(makeAccessJwt("usr-doc-5"));
    registerRefreshHandler(async () => null);
    const expiredSpy = vi.fn();
    setOnSessionExpired(expiredSpy);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 401,
          success: false,
          errorCode: "SYS_008",
          message: "Cần đăng nhập lại",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      authService.regenerateRecoveryCodes({
        currentPassword: "CurrentPassword!1",
        code: "654321",
      }),
    ).rejects.toMatchObject({ status: 401, errorCode: "SYS_008" });

    expect(expiredSpy).toHaveBeenCalledTimes(1);
  });
});

describe("authService.changePassword", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("posts currentPassword and newPassword to /v1/auth/change-password", async () => {
    setSession(makeAccessJwt("usr-doc-6"));
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          success: true,
          message: "Đổi mật khẩu thành công",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await authService.changePassword({
      currentPassword: "TempPassword!1",
      newPassword: "StrongPassword!2",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/change-password");
    expect(JSON.parse(String(init.body))).toEqual({
      currentPassword: "TempPassword!1",
      newPassword: "StrongPassword!2",
    });
  });
});

