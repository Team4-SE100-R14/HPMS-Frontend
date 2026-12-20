import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH,
  aiReportService,
  formatCooldownRemaining,
  formatMonthLabelVi,
  getComparisonMonthRange,
  getDefaultAiReportMonth,
  getRecentAiReportMonths,
  isSafeAiReportDownloadUrl,
  parseAiInsightFull,
  validateAiReportRecipientInput,
} from "./aiReportService";
import { ApiError, ERROR_CODE_MESSAGES } from "./apiError";
import { httpClient } from "./httpClient";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("aiReportService API integration", () => {
  it("calls GET /v1/analytics/monthly-data with months and topDiseases query", async () => {
    const getSpy = vi.spyOn(httpClient, "get").mockResolvedValueOnce({
      evaluationMonth: "2026-11",
      comparisonPeriod: "2026-09..2026-11",
      generatedAt: "2026-12-01T00:00:00Z",
      months: [],
    });

    await aiReportService.getMonthlyData({
      months: ["2026-11", "2026-10", "2026-09"],
      topDiseases: 5,
    });

    expect(getSpy).toHaveBeenCalledWith("/v1/analytics/monthly-data", {
      query: {
        months: ["2026-11", "2026-10", "2026-09"],
        topDiseases: 5,
      },
      signal: undefined,
    });
  });

  it("calls POST /v1/analytics/ai-report/trigger with full query params and handles 429 RPT_015", async () => {
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValueOnce({
      reportId: "RPT-AI-001",
      reportMonth: "2026-11",
      comparisonPeriod: "2026-09..2026-11",
      generatedAt: "2026-12-01T01:00:00Z",
      triggerMode: "MANUAL",
      factCheckStatus: "PENDING",
      webhookDispatched: true,
      cooldownUntil: "2026-12-01T01:15:00Z",
      message: "Triggered",
      disclaimer: "AI disclaimer",
    });

    const res = await aiReportService.triggerAiReport({
      month: "2026-11",
      monthsCount: 3,
      topDiseases: 5,
      compareMonth: "2025-11",
      compareMonthsCount: 3,
    });

    expect(res.reportId).toBe("RPT-AI-001");
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/analytics/ai-report/trigger",
      undefined,
      {
        query: {
          month: "2026-11",
          monthsCount: 3,
          topDiseases: 5,
          compareMonth: "2025-11",
          compareMonthsCount: 3,
        },
        signal: undefined,
      },
    );

    const err429 = new ApiError({
      status: 429,
      errorCode: "RPT_015",
      message: ERROR_CODE_MESSAGES.RPT_015,
    });
    vi.spyOn(httpClient, "post").mockRejectedValueOnce(err429);

    await expect(
      aiReportService.triggerAiReport({ month: "2026-11" }),
    ).rejects.toMatchObject({ status: 429, errorCode: "RPT_015" });
  });

  it("returns null from findAiReportByMonth on 404 or RPT_012 and rethrows other errors", async () => {
    vi.spyOn(httpClient, "get").mockRejectedValueOnce(
      new ApiError({
        status: 404,
        errorCode: "RPT_012",
        message: "Not found",
      }),
    );

    const missing = await aiReportService.findAiReportByMonth("2026-11");
    expect(missing).toBeNull();

    vi.spyOn(httpClient, "get").mockRejectedValueOnce(
      new ApiError({ status: 500, errorCode: "SYS_001", message: "Server error" }),
    );

    await expect(
      aiReportService.findAiReportByMonth("2026-11"),
    ).rejects.toMatchObject({ status: 500 });
  });

  it("calls GET by id, GET download URL, and recipients CRUD endpoints", async () => {
    const getSpy = vi.spyOn(httpClient, "get");
    const postSpy = vi.spyOn(httpClient, "post");
    const putSpy = vi.spyOn(httpClient, "put");
    const deleteSpy = vi.spyOn(httpClient, "delete");

    getSpy.mockResolvedValueOnce({ reportId: "RPT-1" });
    await aiReportService.getAiReportById("RPT-1");
    expect(getSpy).toHaveBeenCalledWith("/v1/analytics/ai-report/RPT-1", {
      signal: undefined,
    });

    getSpy.mockResolvedValueOnce({
      url: "https://s3.example.com/report.pdf",
      expiresInSeconds: 300,
    });
    await aiReportService.getAiReportDownloadUrl("RPT-1");
    expect(getSpy).toHaveBeenCalledWith(
      "/v1/analytics/ai-report/RPT-1/download",
      { signal: undefined },
    );

    getSpy.mockResolvedValueOnce([]);
    await aiReportService.listRecipients();
    expect(getSpy).toHaveBeenCalledWith("/v1/analytics/ai-report/recipients", {
      signal: undefined,
    });

    postSpy.mockResolvedValueOnce({ recipientId: "REC-1" });
    await aiReportService.createRecipient({
      channel: "EMAIL",
      destination: "  director@hospital.vn  ",
      label: "  Ban Giam doc  ",
    });
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/analytics/ai-report/recipients",
      {
        channel: "EMAIL",
        destination: "director@hospital.vn",
        label: "Ban Giam doc",
        active: true,
      },
      { signal: undefined },
    );

    putSpy.mockResolvedValueOnce({ recipientId: "REC-1", active: false });
    await aiReportService.updateRecipient("REC-1", {
      channel: "EMAIL",
      destination: "director@hospital.vn",
      label: "",
      active: false,
    });
    expect(putSpy).toHaveBeenCalledWith(
      "/v1/analytics/ai-report/recipients/REC-1",
      {
        channel: "EMAIL",
        destination: "director@hospital.vn",
        label: null,
        active: false,
      },
      { signal: undefined },
    );

    deleteSpy.mockResolvedValueOnce(undefined);
    await aiReportService.deleteRecipient("REC-1");
    expect(deleteSpy).toHaveBeenCalledWith(
      "/v1/analytics/ai-report/recipients/REC-1",
      { signal: undefined },
    );
  });
});

describe("aiReportService helpers & validators", () => {
  it("parses structured JSON and plain-text aiInsightFull payloads", () => {
    const structured = parseAiInsightFull(
      JSON.stringify({
        executive_summary: "Lượt khám tăng 8% so với tháng trước.",
        highlights: ["Công suất giường ổn định 82%"],
        alerts: ["Cần bổ sung nhân lực khoa Nội"],
      }),
    );
    expect(structured).toEqual({
      executiveSummary: "Lượt khám tăng 8% so với tháng trước.",
      highlights: ["Công suất giường ổn định 82%"],
      alerts: ["Cần bổ sung nhân lực khoa Nội"],
      rawText: null,
    });

    const plain = parseAiInsightFull("Bản tóm tắt dạng văn bản thuần.");
    expect(plain).toEqual({
      executiveSummary: null,
      highlights: [],
      alerts: [],
      rawText: "Bản tóm tắt dạng văn bản thuần.",
    });

    expect(parseAiInsightFull(null)).toEqual({
      executiveSummary: null,
      highlights: [],
      alerts: [],
      rawText: null,
    });
  });

  it("validates recipient email, Telegram Chat ID, and 120-char label limit", () => {
    expect(
      validateAiReportRecipientInput("EMAIL", "director@hospital.vn", "GĐ"),
    ).toBeNull();
    expect(validateAiReportRecipientInput("EMAIL", "not-an-email")).not.toBeNull();

    expect(
      validateAiReportRecipientInput("TELEGRAM", "-1001234567890"),
    ).toBeNull();
    expect(validateAiReportRecipientInput("TELEGRAM", "abc")).not.toBeNull();

    const longLabel = "A".repeat(AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH + 1);
    expect(
      validateAiReportRecipientInput("EMAIL", "a@b.vn", longLabel),
    ).not.toBeNull();
  });

  it("computes month ranges, labels, cooldown timer, and safe download URLs", () => {
    const refDate = new Date("2026-12-15T03:00:00Z");
    expect(getDefaultAiReportMonth(refDate)).toBe("2026-11");
    expect(getRecentAiReportMonths(3, refDate)).toEqual([
      "2026-12",
      "2026-11",
      "2026-10",
    ]);
    expect(getComparisonMonthRange("2026-02", 3)).toEqual([
      "2026-02",
      "2026-01",
      "2025-12",
    ]);
    expect(formatMonthLabelVi("2026-02")).toBe("Tháng 2/2026");
    expect(formatCooldownRemaining(125_000)).toBe("02:05");
    expect(isSafeAiReportDownloadUrl("https://s3.amazonaws.com/a.pdf")).toBe(
      true,
    );
    expect(isSafeAiReportDownloadUrl("javascript:alert(1)")).toBe(false);
  });
});
