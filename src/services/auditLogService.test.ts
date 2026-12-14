import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, isAbortError } from "./apiError";
import {
  AUDIT_DEFAULT_PAGE_SIZE,
  AUDIT_MAX_PAGE_SIZE,
  auditLogService,
} from "./auditLogService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAdminJwt(sub = "usr-admin-1"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "ADMIN",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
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

describe("auditLogService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeAdminJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("queries GET /v1/reports/audit-logs with trimmed optional params and server pagination", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        timestamp: "2026-12-12T10:00:00Z",
        status: 200,
        success: true,
        message: "Success",
        data: [
          {
            logId: "log_101",
            timestamp: "2026-12-12T09:50:00Z",
            actorUserId: "usr_admin_1",
            actorUsername: "admin.hung",
            actorStaffId: "NV-001",
            actionType: "RESET_MFA",
            dataEntity: "staff_account",
            targetId: "NV-002",
            outcome: "SUCCESS",
            hasDetail: true,
          },
        ],
        pagination: {
          page: 1,
          size: 50,
          totalElements: 51,
          totalPages: 2,
          hasNext: false,
          hasPrevious: true,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const controller = new AbortController();
    const result = await auditLogService.searchAuditLogs(
      {
        from: "2026-12-01",
        to: "2026-12-12",
        actor: "  admin.hung ",
        actionType: "RESET_MFA",
        dataEntity: "   ",
        targetId: " NV-002 ",
        outcome: "",
        page: 1,
        size: 50,
      },
      { signal: controller.signal },
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    const parsedUrl = new URL(requestUrl, "http://localhost");
    expect(parsedUrl.pathname).toBe("/api/v1/reports/audit-logs");
    expect(parsedUrl.searchParams.get("from")).toBe("2026-12-01");
    expect(parsedUrl.searchParams.get("to")).toBe("2026-12-12");
    expect(parsedUrl.searchParams.get("actor")).toBe("admin.hung");
    expect(parsedUrl.searchParams.get("actionType")).toBe("RESET_MFA");
    expect(parsedUrl.searchParams.get("targetId")).toBe("NV-002");
    expect(parsedUrl.searchParams.has("dataEntity")).toBe(false);
    expect(parsedUrl.searchParams.has("outcome")).toBe(false);
    expect(parsedUrl.searchParams.get("page")).toBe("1");
    expect(parsedUrl.searchParams.get("size")).toBe("50");
    expect(requestInit.method).toBe("GET");
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.actionType).toBe("RESET_MFA");
    expect(result.pagination.totalElements).toBe(51);
  });

  it("clamps page and size to backend limits and falls back pagination metadata", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        jsonResponse({
          timestamp: "2026-12-12T10:00:00Z",
          status: 200,
          success: true,
          message:
            "No system activity logs found matching the specified criteria.",
          data: [],
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const empty = await auditLogService.searchAuditLogs({
      from: "2026-12-10",
      to: "2026-12-12",
      page: -3,
      size: 999,
    });

    const parsedUrl = new URL(
      fetchMock.mock.calls[0]?.[0] as string,
      "http://localhost",
    );
    expect(parsedUrl.searchParams.get("page")).toBe("0");
    expect(parsedUrl.searchParams.get("size")).toBe(String(AUDIT_MAX_PAGE_SIZE));
    expect(empty.items).toEqual([]);
    expect(empty.pagination.totalElements).toBe(0);
    expect(empty.pagination.size).toBe(AUDIT_MAX_PAGE_SIZE);

    await auditLogService.searchAuditLogs({
      from: "2026-12-10",
      to: "2026-12-12",
    });
    const defaultUrl = new URL(
      fetchMock.mock.calls[1]?.[0] as string,
      "http://localhost",
    );
    expect(defaultUrl.searchParams.get("size")).toBe(
      String(AUDIT_DEFAULT_PAGE_SIZE),
    );
  });

  it("fetches sanitized audit log detail by encoded logId", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        timestamp: "2026-12-12T10:00:00Z",
        status: 200,
        success: true,
        data: {
          entry: {
            logId: "log/1",
            timestamp: "2026-12-12T09:50:00Z",
            actorUserId: "usr_1",
            actorUsername: "admin.a",
            actorStaffId: "NV-1",
            actionType: "UNMASK",
            dataEntity: "patient",
            targetId: "BN-26-0001",
            outcome: "SUCCESS",
            hasDetail: true,
          },
          changeDiff: {
            phone: "***",
            note: "CCCD *** da kiem tra",
          },
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const detail = await auditLogService.getAuditLogDetail(" log/1 ");

    const parsedUrl = new URL(
      fetchMock.mock.calls[0]?.[0] as string,
      "http://localhost",
    );
    expect(parsedUrl.pathname).toBe("/api/v1/reports/audit-logs/log%2F1");
    expect(detail.entry.actionType).toBe("UNMASK");
    expect(detail.changeDiff).toEqual({
      phone: "***",
      note: "CCCD *** da kiem tra",
    });
  });

  it("propagates RPT_010 (404), 403 Forbidden, and client abort errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            timestamp: "2026-12-12T10:00:00Z",
            status: 404,
            success: false,
            errorCode: "RPT_010",
            message: "Không tìm thấy bản ghi nhật ký này",
          },
          404,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            timestamp: "2026-12-12T10:00:00Z",
            status: 403,
            success: false,
            errorCode: "SYS_009",
            message: "Forbidden",
          },
          403,
        ),
      )
      .mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      auditLogService.getAuditLogDetail("missing"),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      errorCode: "RPT_010",
    } satisfies Partial<ApiError>);

    await expect(
      auditLogService.searchAuditLogs({
        from: "2026-12-01",
        to: "2026-12-12",
      }),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
    } satisfies Partial<ApiError>);

    try {
      await auditLogService.getAuditLogDetail("log_abort");
      expect.unreachable("Expected abort error");
    } catch (err) {
      expect(isAbortError(err)).toBe(true);
    }
  });

  it("rejects blank logId locally with SYS_006 without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      auditLogService.getAuditLogDetail("   "),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      errorCode: "SYS_006",
    } satisfies Partial<ApiError>);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
