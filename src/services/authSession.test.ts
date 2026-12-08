import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import { confirmServerLogout, performTokenRefresh } from "./authSession";
import {
  getAccessToken,
  registerRefreshHandler,
  resetTokenStoreForTests,
  setSession,
} from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAccessJwt(sub: string, expOffsetSec = 900): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "PATIENT",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("authSession confirmServerLogout", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    registerRefreshHandler(performTokenRefresh);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("clears session when POST /v1/auth/logout succeeds with current token", async () => {
    const token = makeAccessJwt("PAT-1");
    setSession(token);

    const postedSync: unknown[] = [];
    class MockBroadcastChannel {
      onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
      constructor(readonly name: string) {}
      postMessage(data: unknown) {
        postedSync.push(data);
      }
      close() {}
    }
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);

    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ status: 200, success: true, data: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await confirmServerLogout();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/logout");
    expect(getAccessToken()).toBeNull();
    expect(postedSync).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "SESSION_CLEARED" }),
      ]),
    );
  });

  it("refreshes access token and retries logout when initial logout returns 401", async () => {
    const expiredToken = makeAccessJwt("PAT-1", -60);
    const refreshedToken = makeAccessJwt("PAT-1", 900);
    setSession(expiredToken);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 401, success: false, errorCode: "SYS_008", message: "Hết hạn" },
          401,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            accessToken: refreshedToken,
            tokenType: "Bearer",
            expiresInSeconds: 900,
            role: "PATIENT",
            mustChangePassword: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: null }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await confirmServerLogout({ allDevices: true });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/logout");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/auth/refresh");
    expect(fetchMock.mock.calls[2]?.[0]).toBe("/api/v1/auth/logout");
    const retryInit = fetchMock.mock.calls[2]?.[1] as RequestInit;
    expect((retryInit.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${refreshedToken}`,
    );
    expect(getAccessToken()).toBeNull();
  });

  it("throws ApiError and preserves session when retried logout fails with 500", async () => {
    const expiredToken = makeAccessJwt("PAT-1", -60);
    const refreshedToken = makeAccessJwt("PAT-1", 900);
    setSession(expiredToken);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 401, success: false, errorCode: "SYS_008", message: "Hết hạn" },
          401,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            accessToken: refreshedToken,
            tokenType: "Bearer",
            expiresInSeconds: 900,
            role: "PATIENT",
            mustChangePassword: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 500, success: false, errorCode: "SYS_001", message: "Lỗi hệ thống" },
          500,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(confirmServerLogout()).rejects.toMatchObject({
      status: 500,
      errorCode: "SYS_001",
    });
    expect(getAccessToken()).toBe(refreshedToken);
  });

  it("throws ApiError and preserves session when refresh fails transiently after 401", async () => {
    const expiredToken = makeAccessJwt("PAT-1", -60);
    setSession(expiredToken);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 401, success: false, errorCode: "SYS_008", message: "Hết hạn" },
          401,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 503, success: false, errorCode: null, message: "Tạm ngưng" },
          503,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(confirmServerLogout()).rejects.toBeInstanceOf(ApiError);
    expect(getAccessToken()).toBe(expiredToken);
  });

  it("clears session when refresh fails terminally with 401 AUTH_011", async () => {
    const expiredToken = makeAccessJwt("PAT-1", -60);
    setSession(expiredToken);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 401, success: false, errorCode: "SYS_008", message: "Hết hạn" },
          401,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 401,
            success: false,
            errorCode: "AUTH_011",
            message: "Phiên không hợp lệ",
          },
          401,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(confirmServerLogout()).resolves.toBeUndefined();
    expect(getAccessToken()).toBeNull();
  });

  it("throws ApiError and preserves session when initial logout fails with 500", async () => {
    const token = makeAccessJwt("PAT-1");
    setSession(token);

    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        { status: 500, success: false, errorCode: "SYS_001", message: "Lỗi máy chủ" },
        500,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(confirmServerLogout()).rejects.toMatchObject({
      status: 500,
      errorCode: "SYS_001",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe(token);
  });
});

