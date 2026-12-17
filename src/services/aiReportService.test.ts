import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  aiReportService,
  formatCooldownRemaining,
  isSafeAiReportDownloadUrl,
  parseAiInsightFull,
  validateAiReportRecipientInput,
} from "./aiReportService";
import { ApiError } from "./apiError";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAdminJwt(): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: "usr-admin-1",
      role: "ADMIN",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonEnvelope(status: number, data: unknown, extra?: Record<string, unknown>) {
  return new Response(
    JSON.stringify({
      timestamp: "2026-12-17T15:00:00Z",
      status,
      success: status >= 200 && status < 300,
      message: "OK",
      data,
      ...extra,
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("aiReportService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeAdminJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("triggers manual AI report via POST /v1/analytics/ai-report/trigger", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonEnvelope(202, {
        reportId: "air_123",
        reportMonth: "2026-11",
        comparisonPeriod: "2026-09..2026-11",
        generatedAt: "2026-12-17T15:00:00Z",
        triggerMode: "MANUAL",
        factCheckStatus: "PENDING",
        webhookDispatched: true,
        cooldownUntil: "2026-12-17T15:15:00Z",
        message: "AI report workflow triggered.",
        disclaimer: "DISCLAIMER: AI reference only.",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await aiReportService.triggerAiReport({
      month: "2026-11",
      monthsCount: 3,
      topDiseases: 5,
      compareMonth: "2025-11",
      compareMonthsCount: 3,
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url, "http://localhost");
    expect(init.method).toBe("POST");
    expect(parsed.pathname).toBe("/api/v1/analytics/ai-report/trigger");
    expect(parsed.searchParams.get("month")).toBe("2026-11");
    expect(parsed.searchParams.get("monthsCount")).toBe("3");
    expect(parsed.searchParams.get("topDiseases")).toBe("5");
    expect(parsed.searchParams.get("compareMonth")).toBe("2025-11");
    expect(parsed.searchParams.get("compareMonthsCount")).toBe("3");
    expect(result.reportId).toBe("air_123");
    expect(result.webhookDispatched).toBe(true);
  });

  it("surfaces HTTP 429 RPT_015 cooldown error cleanly", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonEnvelope(429, null, {
        errorCode: "RPT_015",
        message:
          "Monthly AI reporting workflow was triggered recently. Please wait before re-triggering.",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      aiReportService.triggerAiReport({ month: "2026-11" }),
    ).rejects.toMatchObject({
      status: 429,
      errorCode: "RPT_015",
    } satisfies Partial<ApiError>);
  });

  it("returns null from findAiReportByMonth when backend responds 404 RPT_012", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonEnvelope(404, null, {
        errorCode: "RPT_012",
        message: "Không có báo cáo với mã này",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await aiReportService.findAiReportByMonth("2026-10");
    expect(result).toBeNull();
  });

  it("fetches report by id, download link, monthly data, and recipient CRUD endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonEnvelope(200, {
          reportId: "air_123",
          reportMonth: "2026-11",
          comparisonPeriod: "2026-09..2026-11",
          factCheckStatus: "VERIFIED",
          aiInsightSummary: "Tóm tắt",
          aiInsightFull: JSON.stringify({
            executive_summary: "Tóm tắt",
            highlights: ["Điểm 1 [KPI-1]"],
            alerts: ["Cảnh báo 1"],
          }),
          reportS3Key: "reports/2026-11/air_123.json",
          pipelineExecutionArn: "arn:aws:states:ap-southeast-2:123:execution:x",
          generatedAt: "2026-12-17T15:00:00Z",
          emailDispatchedAt: "2026-12-17T15:01:00Z",
          zaloDispatchedAt: "2026-12-17T15:01:00Z",
          downloadable: true,
        }),
      )
      .mockResolvedValueOnce(
        jsonEnvelope(200, {
          url: "https://example-bucket.s3.amazonaws.com/report.json?sig=abc",
          expiresInSeconds: 900,
        }),
      )
      .mockResolvedValueOnce(
        jsonEnvelope(200, {
          evaluationMonth: "2026-11",
          comparisonPeriod: "2026-11..2026-11",
          generatedAt: "2026-12-17T15:00:00Z",
          months: [],
        }),
      )
      .mockResolvedValueOnce(jsonEnvelope(200, []))
      .mockResolvedValueOnce(
        jsonEnvelope(201, {
          recipientId: "rcp_1",
          channel: "TELEGRAM",
          destination: "-1001234567890",
          label: "Ban Giám đốc",
          active: true,
          createdAt: "2026-12-17T15:00:00Z",
          updatedAt: "2026-12-17T15:00:00Z",
        }),
      )
      .mockResolvedValueOnce(
        jsonEnvelope(200, {
          recipientId: "rcp_1",
          channel: "TELEGRAM",
          destination: "-1001234567890",
          label: "Ban Giám đốc",
          active: false,
          createdAt: "2026-12-17T15:00:00Z",
          updatedAt: "2026-12-17T15:02:00Z",
        }),
      )
      .mockResolvedValueOnce(jsonEnvelope(200, null));

    vi.stubGlobal("fetch", fetchMock);

    const detail = await aiReportService.getAiReportById("air_123");
    expect(detail.factCheckStatus).toBe("VERIFIED");

    const download = await aiReportService.getAiReportDownloadUrl("air_123");
    expect(isSafeAiReportDownloadUrl(download.url)).toBe(true);

    const metrics = await aiReportService.getMonthlyData({
      months: ["2026-11"],
      topDiseases: 5,
    });
    expect(metrics.evaluationMonth).toBe("2026-11");

    const list = await aiReportService.listRecipients();
    expect(list).toEqual([]);

    const created = await aiReportService.createRecipient({
      channel: "TELEGRAM",
      destination: "-1001234567890",
      label: "Ban Giám đốc",
    });
    expect(created.recipientId).toBe("rcp_1");

    const updated = await aiReportService.updateRecipient("rcp_1", {
      channel: "TELEGRAM",
      destination: "-1001234567890",
      label: "Ban Giám đốc",
      active: false,
    });
    expect(updated.active).toBe(false);

    await aiReportService.deleteRecipient("rcp_1");
    expect(fetchMock).toHaveBeenCalledTimes(7);
  });

  it("parses structured JSON and plain text aiInsightFull safely", () => {
    const structured = parseAiInsightFull(
      JSON.stringify({
        executive_summary: "Tổng quan tháng 11",
        highlights: ["Khoa Nội dẫn đầu [KPI-1]"],
        alerts: ["Cần bổ sung giường ICU"],
      }),
    );
    expect(structured.executiveSummary).toBe("Tổng quan tháng 11");
    expect(structured.highlights).toEqual(["Khoa Nội dẫn đầu [KPI-1]"]);
    expect(structured.alerts).toEqual(["Cần bổ sung giường ICU"]);
    expect(structured.rawText).toBeNull();

    const plain = parseAiInsightFull("Bản tóm tắt dạng văn bản thuần.");
    expect(plain.rawText).toBe("Bản tóm tắt dạng văn bản thuần.");
  });

  it("validates recipient inputs and formats cooldown countdown", () => {
    expect(validateAiReportRecipientInput("EMAIL", "admin@hpms.vn")).toBeNull();
    expect(validateAiReportRecipientInput("EMAIL", "bad-email")).not.toBeNull();
    expect(validateAiReportRecipientInput("TELEGRAM", "-1001234567890")).toBeNull();
    expect(validateAiReportRecipientInput("TELEGRAM", "abc")).not.toBeNull();
    expect(formatCooldownRemaining(90_000)).toBe("01:30");
    expect(formatCooldownRemaining(0)).toBe("00:00");
  });
});
