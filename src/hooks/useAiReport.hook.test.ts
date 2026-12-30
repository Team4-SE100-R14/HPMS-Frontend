// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { FormEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiReportService } from "@/services/aiReportService";
import { ApiError } from "@/services/apiError";
import type {
  AiReportDetailResponse,
  AiReportRecipientResponse,
  MonthlyMetricsReportResponse,
} from "@/types/analytics";
import {
  readStoredAiCooldowns,
  useAiReport,
  writeStoredAiCooldowns,
} from "./useAiReport";

function makeDetail(
  overrides: Partial<AiReportDetailResponse> = {},
): AiReportDetailResponse {
  return {
    reportId: "air_001",
    reportMonth: "2026-11",
    comparisonPeriod: "2026-10",
    factCheckStatus: "VERIFIED",
    aiInsightSummary: "Tóm tắt điều hành tháng 11",
    aiInsightFull: JSON.stringify({
      executive_summary: "Tổng quan tháng 11",
      highlights: ["Khoa Nội dẫn đầu"],
      alerts: ["Theo dõi tồn kho thuốc"],
    }),
    reportS3Key: "gold/reports/2026-11/air_001.html",
    pipelineExecutionArn: "arn:aws:states:ap-southeast-2:123:exec:1",
    generatedAt: "2026-11-01T00:00:00Z",
    emailDispatchedAt: "2026-11-01T00:01:00Z",
    zaloDispatchedAt: null,
    downloadable: true,
    ...overrides,
  };
}

function makeMetrics(): MonthlyMetricsReportResponse {
  return {
    evaluationMonth: "2026-11",
    comparisonPeriod: "2026-09..2026-11",
    generatedAt: "2026-12-01T00:00:00Z",
    months: [],
  };
}

function makeRecipient(
  overrides: Partial<AiReportRecipientResponse> = {},
): AiReportRecipientResponse {
  return {
    recipientId: "rec-1",
    channel: "TELEGRAM",
    destination: "123456789",
    label: "Ban Giám đốc",
    active: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("useAiReport hook lifecycle & actions", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it("reads and writes stored cooldowns safely", () => {
    const future = Date.now() + 60_000;
    const past = Date.now() - 10_000;
    writeStoredAiCooldowns({ "2026-11": future, "2026-10": past });
    expect(readStoredAiCooldowns()).toEqual({ "2026-11": future });
  });

  it("loads report, metrics, history, recipients and supports trigger, status check, download, and recipient CRUD", async () => {
    const onNotify = vi.fn();
    const detail = makeDetail();
    const recipient = makeRecipient();

    vi.spyOn(aiReportService, "findAiReportByMonth").mockResolvedValue(detail);
    vi.spyOn(aiReportService, "getMonthlyData").mockResolvedValue(makeMetrics());
    vi.spyOn(aiReportService, "listRecipients").mockResolvedValue([recipient]);

    const { result } = renderHook(() =>
      useAiReport({ enabled: true, onNotify }),
    );

    await waitFor(() => {
      expect(result.current.refreshing).toBe(false);
    });
    expect(result.current.report?.reportId).toBe("air_001");
    expect(result.current.activeTelegramCount).toBe(1);
    expect(result.current.activeEmailCount).toBe(0);
    expect(result.current.effectiveSummary).toBe("Tóm tắt điều hành tháng 11");

    // Download opened cleanly
    const mockPopup = {
      opener: window,
      closed: false,
      close: vi.fn(),
      location: { replace: vi.fn() },
    };
    vi.spyOn(window, "open").mockReturnValue(mockPopup as unknown as Window);
    vi.spyOn(aiReportService, "getAiReportDownloadUrl").mockResolvedValue({
      url: "https://s3.ap-southeast-2.amazonaws.com/bucket/report.html",
      expiresInSeconds: 300,
    });

    await act(async () => {
      await result.current.handleDownload();
    });
    expect(mockPopup.location.replace).toHaveBeenCalled();

    // Download blocked sets fallback and dismiss clears it
    vi.spyOn(window, "open").mockReturnValue(null);
    await act(async () => {
      await result.current.handleDownload();
    });
    expect(result.current.downloadFallback?.reportId).toBe("air_001");
    act(() => {
      result.current.dismissDownloadFallback();
    });
    expect(result.current.downloadFallback).toBeNull();

    // Select future month rejected by handleTrigger
    act(() => {
      result.current.selectMonth("2099-12");
    });
    await act(async () => {
      await result.current.handleTrigger();
    });
    expect(result.current.triggerFeedback?.tone).toBe("error");

    // Select valid month and trigger with webhookDispatched: true
    act(() => {
      result.current.selectMonth("2026-10");
    });
    await waitFor(() => {
      expect(result.current.loadingReport).toBe(false);
    });

    vi.spyOn(aiReportService, "triggerAiReport").mockResolvedValueOnce({
      reportId: "air_002",
      reportMonth: "2026-10",
      comparisonPeriod: "2026-09",
      generatedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
      triggerMode: "MANUAL",
      factCheckStatus: "PENDING",
      webhookDispatched: true,
      cooldownUntil: new Date(Date.now() - 5 * 60_000).toISOString(),
      message: "Dispatched",
      disclaimer: "AI",
    });

    await act(async () => {
      await result.current.handleTrigger();
    });
    expect(result.current.report?.reportId).toBe("air_002");
    expect(result.current.triggerFeedback?.tone).toBe("info");

    // Check pending status transitions to VERIFIED
    vi.spyOn(aiReportService, "getAiReportById").mockResolvedValueOnce(
      makeDetail({
        reportId: "air_002",
        reportMonth: "2026-10",
        factCheckStatus: "VERIFIED",
      }),
    );
    await act(async () => {
      await result.current.handleCheckPendingStatus();
    });
    expect(result.current.report?.factCheckStatus).toBe("VERIFIED");

    // Recipient CRUD: create (validation error then success)
    act(() => {
      result.current.openCreateRecipientForm();
    });
    await act(async () => {
      await result.current.handleSaveRecipient({
        preventDefault: vi.fn(),
      } as unknown as FormEvent);
    });
    expect(result.current.recipientFormError).toBeTruthy();

    const createdRec = makeRecipient({
      recipientId: "rec-2",
      channel: "EMAIL",
      destination: "admin@hpms.vn",
      label: "Admin",
    });
    vi.spyOn(aiReportService, "createRecipient").mockResolvedValue(createdRec);
    act(() => {
      result.current.setRecipientChannel("EMAIL");
      result.current.setRecipientDestination("admin@hpms.vn");
      result.current.setRecipientLabel("Admin");
    });
    await act(async () => {
      await result.current.handleSaveRecipient({
        preventDefault: vi.fn(),
      } as unknown as FormEvent);
    });
    expect(result.current.recipients).toHaveLength(2);
    expect(result.current.recipientFormOpen).toBe(false);

    // Edit recipient
    vi.spyOn(aiReportService, "updateRecipient").mockResolvedValue({
      ...createdRec,
      label: "Giám đốc",
    });
    act(() => {
      result.current.openEditRecipientForm(createdRec);
      result.current.setRecipientLabel("Giám đốc");
    });
    await act(async () => {
      await result.current.handleSaveRecipient({
        preventDefault: vi.fn(),
      } as unknown as FormEvent);
    });
    expect(
      result.current.recipients.find((r) => r.recipientId === "rec-2")?.label,
    ).toBe("Giám đốc");

    // Toggle active
    vi.spyOn(aiReportService, "updateRecipient").mockResolvedValue({
      ...createdRec,
      active: false,
    });
    await act(async () => {
      await result.current.handleToggleRecipientActive(createdRec);
    });
    expect(
      result.current.recipients.find((r) => r.recipientId === "rec-2")?.active,
    ).toBe(false);

    // Delete recipient
    vi.spyOn(aiReportService, "deleteRecipient").mockResolvedValue(undefined);
    await act(async () => {
      await result.current.handleDeleteRecipient(createdRec);
    });
    expect(result.current.recipients).toHaveLength(1);

    // Retry helpers & handleRefreshAll
    act(() => {
      result.current.retryReport();
      result.current.retryMetrics();
      result.current.retryHistory();
      result.current.retryRecipients();
      result.current.handleRefreshAll();
    });
  });

  it("handles 429 rate-limit cooldown, webhook fallback, and load errors gracefully", async () => {
    const onNotify = vi.fn();
    vi.spyOn(aiReportService, "findAiReportByMonth").mockRejectedValueOnce(
      new Error("Report load failed"),
    );
    vi.spyOn(aiReportService, "getMonthlyData").mockRejectedValueOnce(
      new Error("Metrics load failed"),
    );
    vi.spyOn(aiReportService, "listRecipients").mockRejectedValueOnce(
      new Error("Recipients load failed"),
    );

    const { result } = renderHook(() =>
      useAiReport({ enabled: true, onNotify }),
    );

    await waitFor(() => {
      expect(result.current.reportError).toContain("Report load failed");
      expect(result.current.metricsError).toContain("Metrics load failed");
      expect(result.current.recipientsError).toContain("Recipients load failed");
    });

    // Trigger 429 rate limit resolves latest report and cooldown
    vi.spyOn(aiReportService, "triggerAiReport").mockRejectedValueOnce(
      new ApiError({
        status: 429,
        errorCode: "RPT_015",
        message: "Rate limited",
      }),
    );
    vi.spyOn(aiReportService, "findAiReportByMonth").mockResolvedValue(
      makeDetail({
        reportMonth: result.current.selectedMonth,
        generatedAt: new Date().toISOString(),
        factCheckStatus: "FAILED",
      }),
    );

    await act(async () => {
      await result.current.handleTrigger();
    });
    expect(result.current.triggerFeedback?.tone).toBe("warning");
    expect(result.current.isInCooldown).toBe(true);
  });
});
