import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/services/apiError";
import type { AiReportDetailResponse } from "@/types/analytics";
import {
  AI_REPORT_MAX_POLL_DURATION_MS,
  AI_REPORT_POLL_INTERVAL_MS,
  computeCooldownUntilFromGeneratedAt,
  loadAiReportHistoryEntries,
  openVerifiedDownloadUrl,
  resolveRateLimitCooldown,
  shouldApplyMonthResult,
  startAiReportPolling,
} from "./useAiReport";

function makeReport(
  overrides: Partial<AiReportDetailResponse> = {},
): AiReportDetailResponse {
  return {
    reportId: "AI-RPT-2026-11",
    reportMonth: "2026-11",
    comparisonPeriod: "2026-09..2026-11",
    factCheckStatus: "PENDING",
    aiInsightSummary: null,
    aiInsightFull: null,
    reportS3Key: null,
    pipelineExecutionArn: null,
    generatedAt: "2026-12-01T10:00:00Z",
    emailDispatchedAt: null,
    zaloDispatchedAt: null,
    downloadable: false,
    ...overrides,
  };
}

describe("useAiReport core helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("computes real remaining cooldown from generatedAt and avoids fabricating 15m lockouts on 429", async () => {
    const now = Date.parse("2026-12-01T10:14:00Z"); // 14 minutes after generatedAt
    const expectedUntil = Date.parse("2026-12-01T10:15:00Z");

    expect(
      computeCooldownUntilFromGeneratedAt("2026-12-01T10:00:00Z", now),
    ).toBe(expectedUntil);

    // Already expired -> null
    expect(
      computeCooldownUntilFromGeneratedAt(
        "2026-12-01T09:40:00Z",
        now,
      ),
    ).toBeNull();

    // Another admin ran it 14 minutes ago -> resolveRateLimitCooldown returns ~1 minute left
    const remoteReport = makeReport({
      reportId: "AI-RPT-2026-11-OTHER",
      generatedAt: "2026-12-01T10:00:00Z",
    });
    const resolved = await resolveRateLimitCooldown({
      targetMonth: "2026-11",
      currentReport: null,
      fetchLatestReport: vi.fn(async () => remoteReport),
      now,
    });
    expect(resolved.latestReport?.reportId).toBe("AI-RPT-2026-11-OTHER");
    expect(resolved.cooldownUntilMs).toBe(expectedUntil);
    expect((resolved.cooldownUntilMs ?? 0) - now).toBe(60_000);

    // If secondary lookup fails and there is no matching currentReport, never invent 15m lockout
    const fallbackUnknown = await resolveRateLimitCooldown({
      targetMonth: "2026-11",
      currentReport: makeReport({ reportMonth: "2026-10" }),
      fetchLatestReport: vi.fn(async () => {
        throw new Error("Network down");
      }),
      now,
    });
    expect(fallbackUnknown.latestReport).toBeNull();
    expect(fallbackUnknown.cooldownUntilMs).toBeNull();
  });

  it("stops auto-poll on 5-minute timeout and restarts cleanly on re-invocation", async () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-12-01T10:00:00Z");
    vi.setSystemTime(startMs);

    const onUpdate = vi.fn();
    const onTimeout = vi.fn();
    let callCount = 0;

    const fetchReportById = vi.fn(async () => {
      callCount += 1;
      return makeReport({ factCheckStatus: "PENDING" });
    });

    const stopFirst = startAiReportPolling({
      reportId: "AI-RPT-2026-11",
      startedAt: startMs,
      fetchReportById,
      onUpdate,
      onTimeout,
    });

    // Advance one poll interval -> 1 request fires
    await vi.advanceTimersByTimeAsync(AI_REPORT_POLL_INTERVAL_MS);
    expect(callCount).toBe(1);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();

    // Advance past 5-minute max duration -> triggers onTimeout and stops polling
    await vi.advanceTimersByTimeAsync(AI_REPORT_MAX_POLL_DURATION_MS + AI_REPORT_POLL_INTERVAL_MS);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    const countAtTimeout = callCount;

    await vi.advanceTimersByTimeAsync(AI_REPORT_POLL_INTERVAL_MS * 3);
    expect(callCount).toBe(countAtTimeout);
    stopFirst();

    // Simulate clicking "Kiểm tra lại ngay" (fresh startedAt + restarted poll loop)
    const restartMs = Date.now();
    const verifiedReport = makeReport({
      factCheckStatus: "VERIFIED",
      downloadable: true,
    });
    const fetchRestarted = vi.fn(async () => verifiedReport);
    const onUpdateRestarted = vi.fn();
    const onTimeoutRestarted = vi.fn();

    const stopSecond = startAiReportPolling({
      reportId: "AI-RPT-2026-11",
      startedAt: restartMs,
      fetchReportById: fetchRestarted,
      onUpdate: onUpdateRestarted,
      onTimeout: onTimeoutRestarted,
    });

    await vi.advanceTimersByTimeAsync(AI_REPORT_POLL_INTERVAL_MS);
    expect(fetchRestarted).toHaveBeenCalledTimes(1);
    expect(onUpdateRestarted).toHaveBeenCalledWith(verifiedReport);

    // Stops automatically once VERIFIED
    await vi.advanceTimersByTimeAsync(AI_REPORT_POLL_INTERVAL_MS * 3);
    expect(fetchRestarted).toHaveBeenCalledTimes(1);
    expect(onTimeoutRestarted).not.toHaveBeenCalled();
    stopSecond();
  });

  it("skips overlapping ticks while a poll request is still in flight", async () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-12-01T10:00:00Z");
    vi.setSystemTime(startMs);

    const deferred: { resolve: ((value: AiReportDetailResponse) => void) | null } = {
      resolve: null,
    };
    const fetchReportById = vi.fn(
      () =>
        new Promise<AiReportDetailResponse>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    const onUpdate = vi.fn();
    const onTimeout = vi.fn();

    const stop = startAiReportPolling({
      reportId: "AI-RPT-2026-11",
      startedAt: startMs,
      fetchReportById,
      onUpdate,
      onTimeout,
    });

    // Advance across 3 intervals while the first request has not settled
    await vi.advanceTimersByTimeAsync(AI_REPORT_POLL_INTERVAL_MS * 3);
    expect(fetchReportById).toHaveBeenCalledTimes(1);
    expect(onUpdate).not.toHaveBeenCalled();

    // Settle first request -> next interval triggers second request
    deferred.resolve?.(makeReport({ factCheckStatus: "PENDING" }));
    await Promise.resolve();
    await Promise.resolve();
    expect(onUpdate).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(AI_REPORT_POLL_INTERVAL_MS);
    expect(fetchReportById).toHaveBeenCalledTimes(2);
    stop();
  });

  it("guards month-switch races so stale month responses do not overwrite the active month", () => {
    expect(shouldApplyMonthResult("2026-11", "2026-11")).toBe(true);
    expect(shouldApplyMonthResult("2026-10", "2026-11")).toBe(false);
  });

  it("opens blank tab synchronously without noopener feature, navigates on valid URL, closes on error/unsafe URL, and returns fallback when blocked", async () => {
    const blocked = await openVerifiedDownloadUrl({
      reportId: "AI-RPT-2026-11",
      reportMonth: "2026-11",
      fetchDownloadUrl: vi.fn(async () => ({
        url: "https://s3.ap-southeast-1.amazonaws.com/hpms/report.pdf?sig=abc",
        expiresInSeconds: 300,
      })),
      openWindow: vi.fn(() => null),
    });
    expect(blocked).toEqual({
      status: "blocked",
      fallback: {
        reportId: "AI-RPT-2026-11",
        reportMonth: "2026-11",
        url: "https://s3.ap-southeast-1.amazonaws.com/hpms/report.pdf?sig=abc",
      },
    });

    const replace = vi.fn();
    const close = vi.fn();
    const popup = {
      opener: { existing: true } as unknown,
      closed: false,
      close,
      location: { replace },
    };
    const openWindow = vi.fn(() => popup);
    const opened = await openVerifiedDownloadUrl({
      reportId: "AI-RPT-2026-11",
      reportMonth: "2026-11",
      fetchDownloadUrl: vi.fn(async () => ({
        url: "https://s3.ap-southeast-1.amazonaws.com/hpms/report.pdf?sig=abc",
        expiresInSeconds: 300,
      })),
      openWindow,
    });
    expect(openWindow).toHaveBeenCalledWith("", "_blank");
    expect(popup.opener).toBeNull();
    expect(replace).toHaveBeenCalledWith(
      "https://s3.ap-southeast-1.amazonaws.com/hpms/report.pdf?sig=abc",
    );
    expect(close).not.toHaveBeenCalled();
    expect(opened.status).toBe("opened");

    const unsafeClose = vi.fn();
    const unsafePopup = {
      opener: { existing: true } as unknown,
      closed: false,
      close: unsafeClose,
      location: { replace: vi.fn() },
    };
    await expect(
      openVerifiedDownloadUrl({
        reportId: "AI-RPT-2026-11",
        reportMonth: "2026-11",
        fetchDownloadUrl: vi.fn(async () => ({
          url: "javascript:alert(1)",
          expiresInSeconds: 300,
        })),
        openWindow: vi.fn(() => unsafePopup),
      }),
    ).rejects.toThrow("Liên kết tải báo cáo không hợp lệ.");
    expect(unsafePopup.opener).toBeNull();
    expect(unsafeClose).toHaveBeenCalledTimes(1);
  });

  it("preserves per-month API errors in history instead of swallowing them as empty", async () => {
    const entries = await loadAiReportHistoryEntries(
      ["2026-11", "2026-10", "2026-09"],
      async (month) => {
        if (month === "2026-11") return makeReport({ reportMonth: "2026-11", factCheckStatus: "VERIFIED" });
        if (month === "2026-10") return null; // genuine 404 / RPT_012
        throw new ApiError({
          status: 500,
          errorCode: null,
          message: "Server failure",
        });
      },
    );

    expect(entries[0]).toMatchObject({
      month: "2026-11",
      error: null,
    });
    expect(entries[0].report?.factCheckStatus).toBe("VERIFIED");

    expect(entries[1]).toEqual({
      month: "2026-10",
      report: null,
      error: null,
    });

    expect(entries[2].month).toBe("2026-09");
    expect(entries[2].report).toBeNull();
    expect(entries[2].error).toBeTruthy();
  });
});
