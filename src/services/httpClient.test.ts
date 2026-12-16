import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import { httpClient } from "./httpClient";
import {
  clearSession,
  getAccessToken,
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

function makeAccessJwt(sub: string, expOffsetSec = 900): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "DOCTOR",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
    }),
  );
  return `${header}.${payload}.sig`;
}

describe("httpClient & single-flight refresh", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("attaches Bearer token and credentials: include, and unwraps BaseResponse.data", async () => {
    const token = makeAccessJwt("USR-1");
    setSession(token);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          timestamp: "2026-12-06T10:00:00Z",
          status: 200,
          success: true,
          data: { ok: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await httpClient.get<{ ok: boolean }>("/v1/encounters/mine");

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/encounters/mine");
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${token}`,
    );
  });

  it("deduplicates concurrent 401 responses into a single refresh call and retries once", async () => {
    const oldToken = makeAccessJwt("USR-1");
    const newToken = makeAccessJwt("USR-1", 1800);
    setSession(oldToken);

    const refreshSpy = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 10));
      setSession(newToken);
      return newToken;
    });
    registerRefreshHandler(refreshSpy);

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === `Bearer ${oldToken}`) {
        return new Response(
          JSON.stringify({
            status: 401,
            success: false,
            errorCode: "SYS_008",
            message: "Hết hạn",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          status: 200,
          success: true,
          data: { refreshed: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const [a, b] = await Promise.all([
      httpClient.get<{ refreshed: boolean }>("/v1/encounters/mine"),
      httpClient.get<{ refreshed: boolean }>("/v1/monitoring/alerts/unacknowledged"),
    ]);

    expect(a).toEqual({ refreshed: true });
    expect(b).toEqual({ refreshed: true });
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe(newToken);
  });

  it("clears session and invokes onSessionExpired when refresh fails", async () => {
    const expiredToken = makeAccessJwt("USR-1");
    setSession(expiredToken);

    const onExpired = vi.fn();
    setOnSessionExpired(onExpired);
    registerRefreshHandler(async () => null);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 401,
          success: false,
          errorCode: "SYS_008",
          message: "Phiên đăng nhập đã hết hạn.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(httpClient.get("/v1/encounters/mine")).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(getAccessToken()).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
    clearSession();
  });

  it("does not trigger refresh on 401 from /v1/auth/staff/login", async () => {
    const refreshSpy = vi.fn();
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
      httpClient.post("/v1/auth/staff/login", { identifier: "u", password: "bad" }, {
        skipAuth: true,
        skipRefresh: true,
      }),
    ).rejects.toMatchObject({
      errorCode: "AUTH_001",
      message: "Thông tin đăng nhập không hợp lệ",
    });

    expect(refreshSpy).not.toHaveBeenCalled();
  });

  it("aborts with timeout error if response body stalls after headers arrive", async () => {
    const stalledStream = new ReadableStream<Uint8Array>({
      start() {
        // Intentionally never enqueue or close to simulate stalled body transfer.
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stalledStream, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      httpClient.get("/v1/encounters/mine", { skipAuth: true, timeoutMs: 25 }),
    ).rejects.toMatchObject({
      status: 408,
      isTimeout: true,
    });
  });

  it("aborts with isAborted when external signal aborts while reading response body", async () => {
    const externalController = new AbortController();
    const stalledStream = new ReadableStream<Uint8Array>({
      start() {},
    });
    const fetchMock = vi.fn().mockImplementation(async () => {
      setTimeout(() => externalController.abort(), 15);
      return new Response(stalledStream, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      httpClient.get("/v1/encounters/mine", {
        skipAuth: true,
        signal: externalController.signal,
        timeoutMs: 5000,
      }),
    ).rejects.toMatchObject({
      status: 0,
      isAborted: true,
    });
  });

  it("serializes array query parameters with repeated keys", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: { ok: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await httpClient.get("/v1/reports/medication-safety", {
      skipAuth: true,
      query: {
        from: "2026-12-01",
        severity: ["SEVERE", "MODERATE"],
      },
    });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "/api/v1/reports/medication-safety?from=2026-12-01&severity=SEVERE&severity=MODERATE",
    );
  });

  it("requestBlob returns blob + headers, refreshes on 401, and parses JSON error responses", async () => {
    const oldToken = makeAccessJwt("USR-ADM");
    const newToken = makeAccessJwt("USR-ADM", 1800);
    setSession(oldToken);

    const refreshSpy = vi.fn().mockImplementation(async () => {
      setSession(newToken);
      return newToken;
    });
    registerRefreshHandler(refreshSpy);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: 401, success: false, errorCode: "SYS_008" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(new Blob(["%PDF-1.7"], { type: "application/pdf" }), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "X-Report-SHA256": "abc123",
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 403,
            success: false,
            errorCode: "RPT_011",
            message: "Bạn không có quyền xuất báo cáo này",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await httpClient.requestBlob("/v1/reports/UC-REPORT-01A/export", {
      method: "POST",
      body: { format: "PDF" },
    });

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(result.status).toBe(200);
    expect(result.headers.get("X-Report-SHA256")).toBe("abc123");
    expect(await result.blob.text()).toBe("%PDF-1.7");

    await expect(
      httpClient.requestBlob("/v1/reports/UC-REPORT-01A/export", {
        method: "POST",
        body: { format: "PDF" },
      }),
    ).rejects.toMatchObject({
      status: 403,
      errorCode: "RPT_011",
    });
  });
});

