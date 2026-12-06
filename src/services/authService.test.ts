import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authService, clearMfaSetupCache } from "./authService";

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

