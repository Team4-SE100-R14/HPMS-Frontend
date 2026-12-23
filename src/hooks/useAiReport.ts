import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AI_REPORT_COOLDOWN_MS,
  AI_REPORT_DEFAULT_MONTHS_COUNT,
  AI_REPORT_DEFAULT_TOP_DISEASES,
  AI_REPORT_DISCLAIMER,
  aiReportService,
  formatMonthLabelVi,
  getComparisonMonthRange,
  getCurrentHospitalMonth,
  getDefaultAiReportMonth,
  getRecentAiReportMonths,
  isSafeAiReportDownloadUrl,
  parseAiInsightFull,
  validateAiReportRecipientInput,
} from "@/services/aiReportService";
import { ApiError, isAbortError } from "@/services/apiError";
import type {
  AiReportChannel,
  AiReportDetailResponse,
  AiReportDownloadResponse,
  AiReportRecipientResponse,
  MonthlyMetricsReportResponse,
} from "@/types/analytics";
import { formatReportError } from "@/utils/reports";

const COOLDOWN_STORAGE_KEY = "hpms.aiReport.cooldowns.v1";
export const AI_REPORT_POLL_INTERVAL_MS = 6_000;
export const AI_REPORT_MAX_POLL_DURATION_MS = 5 * 60 * 1000;
export const AI_REPORT_HISTORY_MONTH_COUNT = 6;

const AI_UNAVAILABLE_FALLBACK_MESSAGE =
  "Dịch vụ AI tạm thời không khả dụng. Đang hiển thị số liệu thống kê chuẩn.";

const EMPTY_HISTORY: AiReportHistoryEntry[] = [];
const EMPTY_RECIPIENTS: AiReportRecipientResponse[] = [];

export type AiReportViewMode = "summary" | "full";

export interface AiReportHistoryEntry {
  month: string;
  report: AiReportDetailResponse | null;
  error?: string | null;
}

export interface AiReportTriggerFeedback {
  tone: "info" | "warning" | "error";
  message: string;
}

export interface AiReportDownloadFallback {
  reportId: string;
  reportMonth: string;
  url: string;
}

export interface PopupWindowLike {
  opener: unknown;
  closed?: boolean;
  close: () => void;
  location: { replace: (url: string) => void };
}

export function readStoredAiCooldowns(now = Date.now()): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const cleaned: Record<string, number> = {};
    for (const [month, ts] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof ts === "number" && Number.isFinite(ts) && ts > now) {
        cleaned[month] = ts;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function writeStoredAiCooldowns(map: Record<string, number>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function computeCooldownUntilFromGeneratedAt(
  generatedAt: string | null | undefined,
  now = Date.now(),
  cooldownMs = AI_REPORT_COOLDOWN_MS,
): number | null {
  if (!generatedAt) return null;
  const generatedMs = Date.parse(generatedAt);
  if (!Number.isFinite(generatedMs)) return null;
  const untilMs = generatedMs + cooldownMs;
  return untilMs > now ? untilMs : null;
}

export function shouldApplyMonthResult(
  activeMonth: string,
  targetMonth: string,
): boolean {
  return activeMonth === targetMonth;
}

export async function loadAiReportHistoryEntries(
  months: readonly string[],
  fetchMonthReport: (
    month: string,
    signal?: AbortSignal,
  ) => Promise<AiReportDetailResponse | null>,
  signal?: AbortSignal,
): Promise<AiReportHistoryEntry[]> {
  return Promise.all(
    months.map(async (month): Promise<AiReportHistoryEntry> => {
      try {
        const detail = await fetchMonthReport(month, signal);
        return { month, report: detail, error: null };
      } catch (error: unknown) {
        if (signal?.aborted || isAbortError(error)) {
          return { month, report: null, error: null };
        }
        return {
          month,
          report: null,
          error: formatReportError(
            error,
            "Không thể tải trạng thái báo cáo của tháng này.",
          ),
        };
      }
    }),
  );
}

export async function resolveRateLimitCooldown({
  targetMonth,
  currentReport,
  fetchLatestReport,
  now = Date.now(),
  cooldownMs = AI_REPORT_COOLDOWN_MS,
}: {
  targetMonth: string;
  currentReport: AiReportDetailResponse | null;
  fetchLatestReport: (month: string) => Promise<AiReportDetailResponse | null>;
  now?: number;
  cooldownMs?: number;
}): Promise<{
  latestReport: AiReportDetailResponse | null;
  cooldownUntilMs: number | null;
}> {
  let latestReport: AiReportDetailResponse | null = null;
  try {
    latestReport = await fetchLatestReport(targetMonth);
  } catch {
    latestReport = null;
  }

  const candidateGeneratedAt =
    latestReport?.generatedAt ??
    (currentReport?.reportMonth === targetMonth
      ? currentReport.generatedAt
      : null);

  const cooldownUntilMs = computeCooldownUntilFromGeneratedAt(
    candidateGeneratedAt,
    now,
    cooldownMs,
  );

  return { latestReport, cooldownUntilMs };
}

export async function openVerifiedDownloadUrl({
  reportId,
  reportMonth,
  fetchDownloadUrl,
  openWindow = (url, target) => window.open(url, target),
}: {
  reportId: string;
  reportMonth: string;
  fetchDownloadUrl: (id: string) => Promise<AiReportDownloadResponse>;
  openWindow?: (url: string, target?: string) => PopupWindowLike | null;
}): Promise<
  | { status: "opened"; url: string }
  | { status: "blocked"; fallback: AiReportDownloadFallback }
> {
  // Open blank tab synchronously within the user gesture (without `noopener` feature,
  // which per HTML spec always forces `window.open` to return `null` even on success),
  // then immediately sever `opener` to prevent reverse tabnabbing.
  const popup = openWindow("", "_blank");
  if (popup) {
    try {
      popup.opener = null;
    } catch {
      // Ignore read-only opener environments.
    }
  }

  try {
    const { url } = await fetchDownloadUrl(reportId);
    if (!isSafeAiReportDownloadUrl(url)) {
      throw new Error("Liên kết tải báo cáo không hợp lệ.");
    }
    if (!popup) {
      return {
        status: "blocked",
        fallback: { reportId, reportMonth, url },
      };
    }
    popup.location.replace(url);
    return { status: "opened", url };
  } catch (error) {
    if (popup && !popup.closed) {
      try {
        popup.close();
      } catch {
        // Ignore close failures on already-closed windows.
      }
    }
    throw error;
  }
}

export function startAiReportPolling({
  reportId,
  startedAt,
  intervalMs = AI_REPORT_POLL_INTERVAL_MS,
  maxDurationMs = AI_REPORT_MAX_POLL_DURATION_MS,
  fetchReportById,
  onUpdate,
  onTimeout,
  now = () => Date.now(),
  setIntervalFn = (handler, delay) => globalThis.setInterval(handler, delay),
  clearIntervalFn = (id) => globalThis.clearInterval(id),
}: {
  reportId: string;
  startedAt: number;
  intervalMs?: number;
  maxDurationMs?: number;
  fetchReportById: (
    id: string,
    signal: AbortSignal,
  ) => Promise<AiReportDetailResponse>;
  onUpdate: (latest: AiReportDetailResponse) => void;
  onTimeout: () => void;
  now?: () => number;
  setIntervalFn?: (
    handler: () => void,
    delay: number,
  ) => ReturnType<typeof globalThis.setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof globalThis.setInterval>) => void;
}): () => void {
  let active = true;
  let inFlight = false;
  const controller = new AbortController();

  const timer = setIntervalFn(() => {
    if (!active) return;
    if (now() - startedAt > maxDurationMs) {
      active = false;
      clearIntervalFn(timer);
      onTimeout();
      return;
    }
    if (inFlight) return;
    inFlight = true;
    void fetchReportById(reportId, controller.signal)
      .then((latest) => {
        if (!active || controller.signal.aborted) return;
        if (latest.factCheckStatus !== "PENDING") {
          active = false;
          clearIntervalFn(timer);
        }
        onUpdate(latest);
      })
      .catch(() => {
        // Keep polling quietly on transient network blips.
      })
      .finally(() => {
        inFlight = false;
      });
  }, intervalMs);

  return () => {
    active = false;
    controller.abort();
    clearIntervalFn(timer);
  };
}

export function useAiReport({
  enabled,
  onNotify,
}: {
  enabled: boolean;
  onNotify: (message: string, variant?: "success" | "error") => void;
}) {
  const currentMonth = useMemo(() => getCurrentHospitalMonth(), []);
  const defaultMonth = useMemo(() => getDefaultAiReportMonth(), []);
  const recentMonths = useMemo(
    () => getRecentAiReportMonths(AI_REPORT_HISTORY_MONTH_COUNT),
    [],
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [monthsCount, setMonthsCount] = useState<number>(
    AI_REPORT_DEFAULT_MONTHS_COUNT,
  );
  const [topDiseases, setTopDiseases] = useState<number>(
    AI_REPORT_DEFAULT_TOP_DISEASES,
  );
  const [showAdvancedCompare, setShowAdvancedCompare] = useState(false);
  const [compareMonth, setCompareMonth] = useState<string>("");
  const [compareMonthsCount, setCompareMonthsCount] = useState<number>(
    AI_REPORT_DEFAULT_MONTHS_COUNT,
  );

  const [reportReloadNonce, setReportReloadNonce] = useState(0);
  const [metricsReloadNonce, setMetricsReloadNonce] = useState(0);
  const [historyReloadNonce, setHistoryReloadNonce] = useState(0);
  const [recipientsReloadNonce, setRecipientsReloadNonce] = useState(0);
  const [pollNonce, setPollNonce] = useState(0);

  const selectedMonthRef = useRef<string>(selectedMonth);
  const reportReloadNonceRef = useRef<number>(reportReloadNonce);
  const pollStartedAtRef = useRef<number>(0);
  const statusCheckAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    selectedMonthRef.current = selectedMonth;
  }, [selectedMonth]);

  useEffect(() => {
    reportReloadNonceRef.current = reportReloadNonce;
  }, [reportReloadNonce]);

  useEffect(() => {
    return () => {
      statusCheckAbortRef.current?.abort();
    };
  }, []);

  const comparisonMonths = useMemo(
    () => getComparisonMonthRange(selectedMonth, monthsCount),
    [selectedMonth, monthsCount],
  );

  const reportRequestKey = `${selectedMonth}|${reportReloadNonce}`;
  const metricsRequestKey = `${selectedMonth}|${comparisonMonths.join(",")}|${topDiseases}|${metricsReloadNonce}`;
  const historyRequestKey = `${recentMonths.join(",")}|${historyReloadNonce}`;
  const recipientsRequestKey = `recipients|${recipientsReloadNonce}`;

  const [reportState, setReportState] = useState<{
    settledKey: string;
    report: AiReportDetailResponse | null;
    error: string | null;
  }>({ settledKey: "", report: null, error: null });

  const [metricsState, setMetricsState] = useState<{
    settledKey: string;
    data: MonthlyMetricsReportResponse | null;
    error: string | null;
  }>({ settledKey: "", data: null, error: null });

  const [historyState, setHistoryState] = useState<{
    settledKey: string;
    entries: AiReportHistoryEntry[];
  }>({ settledKey: "", entries: [] });

  const [recipientsState, setRecipientsState] = useState<{
    settledKey: string;
    items: AiReportRecipientResponse[];
    error: string | null;
  }>({ settledKey: "", items: [], error: null });

  const loadingReport = enabled && reportState.settledKey !== reportRequestKey;
  const report = loadingReport ? null : reportState.report;
  const reportError = loadingReport ? null : reportState.error;

  const loadingMetrics = enabled && metricsState.settledKey !== metricsRequestKey;
  const monthlyMetrics = loadingMetrics ? null : metricsState.data;
  const metricsError = loadingMetrics ? null : metricsState.error;

  const loadingHistory = enabled && historyState.settledKey !== historyRequestKey;
  const history = loadingHistory ? EMPTY_HISTORY : historyState.entries;
  const historyError =
    !loadingHistory &&
    history.length > 0 &&
    history.every((entry) => Boolean(entry.error))
      ? (history[0]?.error ?? "Không thể tải lịch sử báo cáo AI.")
      : null;

  const loadingRecipients =
    enabled && recipientsState.settledKey !== recipientsRequestKey;
  const recipients = loadingRecipients
    ? EMPTY_RECIPIENTS
    : recipientsState.items;
  const recipientsError = loadingRecipients ? null : recipientsState.error;

  const refreshing =
    loadingReport || loadingMetrics || loadingHistory || loadingRecipients;

  const [viewMode, setViewMode] = useState<AiReportViewMode>("full");
  const [triggering, setTriggering] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [triggerFeedback, setTriggerFeedback] =
    useState<AiReportTriggerFeedback | null>(null);
  const [pollTimedOut, setPollTimedOut] = useState(false);

  const [cooldowns, setCooldowns] = useState<Record<string, number>>(() =>
    readStoredAiCooldowns(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [downloading, setDownloading] = useState(false);
  const [downloadFallback, setDownloadFallback] =
    useState<AiReportDownloadFallback | null>(null);

  // Recipients form state
  const [recipientFormOpen, setRecipientFormOpen] = useState(false);
  const [editingRecipientId, setEditingRecipientId] = useState<string | null>(
    null,
  );
  const [recipientChannel, setRecipientChannel] =
    useState<AiReportChannel>("TELEGRAM");
  const [recipientDestination, setRecipientDestination] = useState("");
  const [recipientLabel, setRecipientLabel] = useState("");
  const [recipientActive, setRecipientActive] = useState(true);
  const [recipientFormError, setRecipientFormError] = useState<string | null>(
    null,
  );
  const [savingRecipient, setSavingRecipient] = useState(false);
  const [busyRecipientId, setBusyRecipientId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cooldownUntilMs = cooldowns[selectedMonth] ?? 0;
  const cooldownRemainingMs = Math.max(0, cooldownUntilMs - nowMs);
  const isInCooldown = cooldownRemainingMs > 0;
  const hasActiveCooldown = useMemo(
    () => Object.values(cooldowns).some((ts) => ts > nowMs),
    [cooldowns, nowMs],
  );

  // Tick every second while any cooldown is active
  useEffect(() => {
    if (!enabled || !hasActiveCooldown) return;

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      setCooldowns((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [m, ts] of Object.entries(prev)) {
          if (ts > current) {
            next[m] = ts;
          } else {
            changed = true;
          }
        }
        if (changed) {
          writeStoredAiCooldowns(next);
          return next;
        }
        return prev;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [enabled, hasActiveCooldown]);

  const setMonthCooldown = useCallback((month: string, untilMs: number) => {
    const now = Date.now();
    if (!Number.isFinite(untilMs) || untilMs <= now) return;
    setNowMs(now);
    setCooldowns((prev) => {
      if (prev[month] === untilMs) return prev;
      const next = { ...prev, [month]: untilMs };
      writeStoredAiCooldowns(next);
      return next;
    });
  }, []);

  const syncCooldownFromReport = useCallback(
    (detail: AiReportDetailResponse | null) => {
      if (!detail) return;
      const untilMs = computeCooldownUntilFromGeneratedAt(detail.generatedAt);
      if (untilMs !== null) {
        setMonthCooldown(detail.reportMonth, untilMs);
      }
    },
    [setMonthCooldown],
  );

  const updateHistoryRow = useCallback((detail: AiReportDetailResponse) => {
    setHistoryState((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.month === detail.reportMonth
          ? { month: entry.month, report: detail, error: null }
          : entry,
      ),
    }));
  }, []);

  // Load selected month AI report
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    aiReportService
      .findAiReportByMonth(selectedMonth, { signal: controller.signal })
      .then((detail) => {
        if (!active || controller.signal.aborted) return;
        setReportState({
          settledKey: reportRequestKey,
          report: detail,
          error: null,
        });
        setPollTimedOut(false);
        if (detail?.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now();
        }
        syncCooldownFromReport(detail);
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        setReportState({
          settledKey: reportRequestKey,
          report: null,
          error: formatReportError(
            error,
            "Không thể tải trạng thái báo cáo AI của tháng đã chọn.",
          ),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, reportRequestKey, selectedMonth, syncCooldownFromReport]);

  // Load multi-month baseline metrics
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    aiReportService
      .getMonthlyData(
        { months: comparisonMonths, topDiseases },
        { signal: controller.signal },
      )
      .then((data) => {
        if (!active || controller.signal.aborted) return;
        setMetricsState({
          settledKey: metricsRequestKey,
          data,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        setMetricsState({
          settledKey: metricsRequestKey,
          data: null,
          error: formatReportError(
            error,
            "Không thể tải số liệu đối chiếu của tháng đã chọn.",
          ),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [comparisonMonths, enabled, metricsRequestKey, topDiseases]);

  // Load 6-month history
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    void loadAiReportHistoryEntries(
      recentMonths,
      (month, signal) => aiReportService.findAiReportByMonth(month, { signal }),
      controller.signal,
    ).then((entries) => {
      if (!active || controller.signal.aborted) return;
      setHistoryState({ settledKey: historyRequestKey, entries });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, historyRequestKey, recentMonths]);

  // Load delivery recipients
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    aiReportService
      .listRecipients({ signal: controller.signal })
      .then((items) => {
        if (!active || controller.signal.aborted) return;
        setRecipientsState({
          settledKey: recipientsRequestKey,
          items,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        setRecipientsState({
          settledKey: recipientsRequestKey,
          items: [],
          error: formatReportError(
            error,
            "Không thể tải danh sách người nhận báo cáo AI.",
          ),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, recipientsRequestKey]);

  // Auto-poll while current report is PENDING
  const pendingReportId =
    enabled && report?.factCheckStatus === "PENDING" ? report.reportId : null;

  useEffect(() => {
    if (!pendingReportId) {
      pollStartedAtRef.current = 0;
      return;
    }

    const startedAt = pollStartedAtRef.current || Date.now();
    pollStartedAtRef.current = startedAt;

    return startAiReportPolling({
      reportId: pendingReportId,
      startedAt,
      fetchReportById: (id, signal) =>
        aiReportService.getAiReportById(id, { signal }),
      onTimeout: () => {
        setPollTimedOut(true);
      },
      onUpdate: (latest) => {
        updateHistoryRow(latest);
        syncCooldownFromReport(latest);
        if (shouldApplyMonthResult(selectedMonthRef.current, latest.reportMonth)) {
          setReportState({
            settledKey: `${latest.reportMonth}|${reportReloadNonceRef.current}`,
            report: latest,
            error: null,
          });
          if (latest.factCheckStatus !== "PENDING") {
            setPollTimedOut(false);
          }
        }
        if (latest.factCheckStatus === "VERIFIED") {
          onNotify(
            `Báo cáo AI tháng ${latest.reportMonth} đã vượt qua bước fact-check và sẵn sàng xem.`,
            "success",
          );
        } else if (latest.factCheckStatus === "FAILED") {
          onNotify(
            `Báo cáo AI tháng ${latest.reportMonth} không đạt kiểm tra fact-check.`,
            "error",
          );
        }
      },
    });
  }, [
    onNotify,
    pendingReportId,
    pollNonce,
    syncCooldownFromReport,
    updateHistoryRow,
  ]);

  const selectMonth = useCallback((month: string) => {
    selectedMonthRef.current = month;
    pollStartedAtRef.current = 0;
    statusCheckAbortRef.current?.abort();
    setSelectedMonth(month);
    setTriggerFeedback(null);
    setPollTimedOut(false);
    setDownloadFallback(null);
  }, []);

  const retryReport = useCallback(() => {
    statusCheckAbortRef.current?.abort();
    setPollTimedOut(false);
    setDownloadFallback(null);
    const next = reportReloadNonceRef.current + 1;
    reportReloadNonceRef.current = next;
    setReportReloadNonce(next);
  }, []);

  const retryMetrics = useCallback(() => {
    setMetricsReloadNonce((n) => n + 1);
  }, []);

  const retryHistory = useCallback(() => {
    setHistoryReloadNonce((n) => n + 1);
  }, []);

  const retryRecipients = useCallback(() => {
    setRecipientsReloadNonce((n) => n + 1);
  }, []);

  const handleRefreshAll = useCallback(() => {
    statusCheckAbortRef.current?.abort();
    setPollTimedOut(false);
    setDownloadFallback(null);
    const nextReportNonce = reportReloadNonceRef.current + 1;
    reportReloadNonceRef.current = nextReportNonce;
    setReportReloadNonce(nextReportNonce);
    setMetricsReloadNonce((n) => n + 1);
    setHistoryReloadNonce((n) => n + 1);
    setRecipientsReloadNonce((n) => n + 1);
  }, []);

  const handleCheckPendingStatus = useCallback(async () => {
    if (checkingStatus) return;
    const targetMonth = selectedMonthRef.current;
    const targetReportId = report?.reportId ?? null;

    statusCheckAbortRef.current?.abort();
    const controller = new AbortController();
    statusCheckAbortRef.current = controller;

    setCheckingStatus(true);
    try {
      const latest = targetReportId
        ? await aiReportService.getAiReportById(targetReportId, {
            signal: controller.signal,
          })
        : await aiReportService.findAiReportByMonth(targetMonth, {
            signal: controller.signal,
          });

      if (controller.signal.aborted) return;

      if (latest) {
        updateHistoryRow(latest);
        syncCooldownFromReport(latest);
      }

      if (!shouldApplyMonthResult(selectedMonthRef.current, targetMonth)) {
        return;
      }

      setReportState({
        settledKey: `${targetMonth}|${reportReloadNonceRef.current}`,
        report: latest,
        error: null,
      });

      if (latest?.factCheckStatus === "PENDING") {
        pollStartedAtRef.current = Date.now();
        setPollTimedOut(false);
        setPollNonce((n) => n + 1);
        onNotify(
          "Báo cáo vẫn đang được xử lý. Đã khởi động lại tự động cập nhật trạng thái.",
          "success",
        );
      } else {
        setPollTimedOut(false);
        if (latest?.factCheckStatus === "VERIFIED") {
          onNotify(
            `Báo cáo AI tháng ${latest.reportMonth} đã vượt qua bước fact-check và sẵn sàng xem.`,
            "success",
          );
        } else if (latest?.factCheckStatus === "FAILED") {
          onNotify(
            `Báo cáo AI tháng ${latest.reportMonth} không đạt kiểm tra fact-check.`,
            "error",
          );
        } else {
          onNotify("Đã cập nhật trạng thái mới nhất của báo cáo AI.", "success");
        }
      }
    } catch (error: unknown) {
      if (controller.signal.aborted || isAbortError(error)) return;
      onNotify(
        formatReportError(
          error,
          "Không thể kiểm tra trạng thái mới nhất của báo cáo AI.",
        ),
        "error",
      );
    } finally {
      if (statusCheckAbortRef.current === controller) {
        statusCheckAbortRef.current = null;
      }
      setCheckingStatus(false);
    }
  }, [checkingStatus, onNotify, report, syncCooldownFromReport, updateHistoryRow]);

  const handleTrigger = useCallback(async () => {
    if (triggering || isInCooldown) return;
    const targetMonth = selectedMonth;
    if (targetMonth > currentMonth) {
      setTriggerFeedback({
        tone: "error",
        message: "Không thể tạo báo cáo AI cho tháng trong tương lai.",
      });
      return;
    }
    if (showAdvancedCompare && compareMonth && compareMonth > currentMonth) {
      setTriggerFeedback({
        tone: "error",
        message: "Tháng đối chiếu không được nằm trong tương lai.",
      });
      return;
    }

    setTriggering(true);
    setTriggerFeedback(null);
    setDownloadFallback(null);

    try {
      const response = await aiReportService.triggerAiReport({
        month: targetMonth,
        monthsCount,
        topDiseases,
        compareMonth:
          showAdvancedCompare && compareMonth ? compareMonth : undefined,
        compareMonthsCount:
          showAdvancedCompare && compareMonth ? compareMonthsCount : undefined,
      });

      const resolvedMonth = response.reportMonth || targetMonth;
      const parsedCooldown = Date.parse(response.cooldownUntil);
      const fallbackCooldown =
        computeCooldownUntilFromGeneratedAt(response.generatedAt) ??
        Date.now() + AI_REPORT_COOLDOWN_MS;
      setMonthCooldown(
        resolvedMonth,
        Number.isFinite(parsedCooldown) && parsedCooldown > Date.now()
          ? parsedCooldown
          : fallbackCooldown,
      );

      const optimisticDetail: AiReportDetailResponse = {
        reportId: response.reportId,
        reportMonth: resolvedMonth,
        comparisonPeriod: response.comparisonPeriod,
        factCheckStatus: response.factCheckStatus,
        aiInsightSummary: null,
        aiInsightFull: null,
        reportS3Key: null,
        pipelineExecutionArn: null,
        generatedAt: response.generatedAt,
        emailDispatchedAt: null,
        zaloDispatchedAt: null,
        downloadable: false,
      };
      updateHistoryRow(optimisticDetail);

      const isStillViewingTarget = shouldApplyMonthResult(
        selectedMonthRef.current,
        resolvedMonth,
      );

      if (isStillViewingTarget) {
        setReportState({
          settledKey: `${resolvedMonth}|${reportReloadNonceRef.current}`,
          report: optimisticDetail,
          error: null,
        });
        if (optimisticDetail.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now();
          setPollTimedOut(false);
          setPollNonce((n) => n + 1);
        }
      }

      if (response.webhookDispatched) {
        const msg = `Đã kích hoạt báo cáo AI cho ${formatMonthLabelVi(resolvedMonth)} (mã ${response.reportId}). Hệ thống đang phân tích và sẽ tự động cập nhật trạng thái.`;
        if (isStillViewingTarget) {
          setTriggerFeedback({ tone: "info", message: msg });
        }
        onNotify(msg, "success");
      } else {
        if (isStillViewingTarget) {
          setTriggerFeedback({
            tone: "warning",
            message: AI_UNAVAILABLE_FALLBACK_MESSAGE,
          });
        }
        onNotify(AI_UNAVAILABLE_FALLBACK_MESSAGE, "error");
      }
    } catch (error) {
      const isStillViewingTarget = shouldApplyMonthResult(
        selectedMonthRef.current,
        targetMonth,
      );

      if (
        error instanceof ApiError &&
        (error.status === 429 || error.errorCode === "RPT_015")
      ) {
        const { latestReport, cooldownUntilMs: resolvedCooldown } =
          await resolveRateLimitCooldown({
            targetMonth,
            currentReport: report,
            fetchLatestReport: (month) =>
              aiReportService.findAiReportByMonth(month),
          });

        if (latestReport) {
          updateHistoryRow(latestReport);
          if (shouldApplyMonthResult(selectedMonthRef.current, targetMonth)) {
            setReportState({
              settledKey: `${targetMonth}|${reportReloadNonceRef.current}`,
              report: latestReport,
              error: null,
            });
            if (latestReport.factCheckStatus === "PENDING") {
              pollStartedAtRef.current = Date.now();
              setPollTimedOut(false);
              setPollNonce((n) => n + 1);
            } else {
              setPollTimedOut(false);
            }
          }
        }

        if (resolvedCooldown !== null) {
          setMonthCooldown(targetMonth, resolvedCooldown);
        }

        const friendly429 =
          "Báo cáo AI cho tháng này vừa được kích hoạt trong vòng 15 phút gần đây. Vui lòng chờ hết thời gian hồi trước khi tạo lại.";
        if (shouldApplyMonthResult(selectedMonthRef.current, targetMonth)) {
          setTriggerFeedback({ tone: "warning", message: friendly429 });
        }
        onNotify(friendly429, "error");
      } else {
        const message = formatReportError(
          error,
          "Không thể kích hoạt báo cáo AI. Vui lòng thử lại.",
        );
        if (isStillViewingTarget) {
          setTriggerFeedback({ tone: "error", message });
        }
        onNotify(message, "error");
      }
    } finally {
      setTriggering(false);
    }
  }, [
    compareMonth,
    compareMonthsCount,
    currentMonth,
    isInCooldown,
    monthsCount,
    onNotify,
    report,
    selectedMonth,
    setMonthCooldown,
    showAdvancedCompare,
    topDiseases,
    triggering,
    updateHistoryRow,
  ]);

  const handleDownload = useCallback(async () => {
    if (!report || !report.downloadable || downloading) return;
    const targetReport = report;
    setDownloading(true);
    setDownloadFallback(null);
    try {
      const outcome = await openVerifiedDownloadUrl({
        reportId: targetReport.reportId,
        reportMonth: targetReport.reportMonth,
        fetchDownloadUrl: (id) => aiReportService.getAiReportDownloadUrl(id),
      });
      if (outcome.status === "blocked") {
        if (
          shouldApplyMonthResult(
            selectedMonthRef.current,
            targetReport.reportMonth,
          )
        ) {
          setDownloadFallback(outcome.fallback);
        }
        onNotify(
          "Trình duyệt đã chặn cửa sổ tải báo cáo. Nhấn liên kết trực tiếp bên dưới để mở.",
          "error",
        );
        return;
      }
      onNotify("Đã mở liên kết tải báo cáo AI đã xác minh.", "success");
    } catch (error) {
      onNotify(
        formatReportError(
          error,
          "Không thể tạo liên kết tải báo cáo đã xác minh.",
        ),
        "error",
      );
    } finally {
      setDownloading(false);
    }
  }, [downloading, onNotify, report]);

  const dismissDownloadFallback = useCallback(() => {
    setDownloadFallback(null);
  }, []);

  // Recipient form handlers
  const openCreateRecipientForm = useCallback(() => {
    setEditingRecipientId(null);
    setRecipientChannel("TELEGRAM");
    setRecipientDestination("");
    setRecipientLabel("");
    setRecipientActive(true);
    setRecipientFormError(null);
    setConfirmDeleteId(null);
    setRecipientFormOpen(true);
  }, []);

  const openEditRecipientForm = useCallback((item: AiReportRecipientResponse) => {
    setEditingRecipientId(item.recipientId);
    setRecipientChannel(item.channel);
    setRecipientDestination(item.destination);
    setRecipientLabel(item.label ?? "");
    setRecipientActive(item.active);
    setRecipientFormError(null);
    setConfirmDeleteId(null);
    setRecipientFormOpen(true);
  }, []);

  const closeRecipientForm = useCallback(() => {
    setRecipientFormOpen(false);
    setEditingRecipientId(null);
    setRecipientFormError(null);
  }, []);

  const handleSaveRecipient = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const validationError = validateAiReportRecipientInput(
        recipientChannel,
        recipientDestination,
        recipientLabel,
      );
      if (validationError) {
        setRecipientFormError(validationError);
        return;
      }

      setSavingRecipient(true);
      setRecipientFormError(null);
      try {
        const payload = {
          channel: recipientChannel,
          destination: recipientDestination.trim(),
          label: recipientLabel.trim() || null,
          active: recipientActive,
        };
        if (editingRecipientId) {
          const updated = await aiReportService.updateRecipient(
            editingRecipientId,
            payload,
          );
          setRecipientsState((prev) => ({
            ...prev,
            items: prev.items.map((r) =>
              r.recipientId === updated.recipientId ? updated : r,
            ),
          }));
          onNotify("Đã cập nhật người nhận báo cáo AI.", "success");
        } else {
          const created = await aiReportService.createRecipient(payload);
          if (recipientsError) {
            retryRecipients();
          } else {
            setRecipientsState((prev) => ({
              ...prev,
              items: [...prev.items, created],
            }));
          }
          onNotify("Đã thêm người nhận báo cáo AI mới.", "success");
        }
        closeRecipientForm();
      } catch (error) {
        setRecipientFormError(
          formatReportError(error, "Không thể lưu thông tin người nhận."),
        );
      } finally {
        setSavingRecipient(false);
      }
    },
    [
      closeRecipientForm,
      editingRecipientId,
      onNotify,
      recipientActive,
      recipientChannel,
      recipientDestination,
      recipientLabel,
      recipientsError,
      retryRecipients,
    ],
  );

  const handleToggleRecipientActive = useCallback(
    async (item: AiReportRecipientResponse) => {
      if (busyRecipientId) return;
      setBusyRecipientId(item.recipientId);
      try {
        const updated = await aiReportService.updateRecipient(
          item.recipientId,
          {
            channel: item.channel,
            destination: item.destination,
            label: item.label,
            active: !item.active,
          },
        );
        setRecipientsState((prev) => ({
          ...prev,
          items: prev.items.map((r) =>
            r.recipientId === updated.recipientId ? updated : r,
          ),
        }));
        onNotify(
          updated.active
            ? "Đã bật nhận báo cáo cho địa chỉ này."
            : "Đã tạm dừng gửi báo cáo cho địa chỉ này.",
          "success",
        );
      } catch (error) {
        onNotify(
          formatReportError(error, "Không thể thay đổi trạng thái người nhận."),
          "error",
        );
      } finally {
        setBusyRecipientId(null);
      }
    },
    [busyRecipientId, onNotify],
  );

  const handleDeleteRecipient = useCallback(
    async (item: AiReportRecipientResponse) => {
      if (busyRecipientId) return;
      setBusyRecipientId(item.recipientId);
      try {
        await aiReportService.deleteRecipient(item.recipientId);
        setRecipientsState((prev) => ({
          ...prev,
          items: prev.items.filter((r) => r.recipientId !== item.recipientId),
        }));
        setConfirmDeleteId(null);
        onNotify("Đã xóa người nhận khỏi danh sách gửi báo cáo AI.", "success");
      } catch (error) {
        onNotify(
          formatReportError(error, "Không thể xóa người nhận báo cáo AI."),
          "error",
        );
      } finally {
        setBusyRecipientId(null);
      }
    },
    [busyRecipientId, onNotify],
  );

  const parsedFull = useMemo(
    () => parseAiInsightFull(report?.aiInsightFull),
    [report?.aiInsightFull],
  );
  const effectiveSummary =
    report?.aiInsightSummary?.trim() || parsedFull.executiveSummary || null;
  const activeTelegramCount = useMemo(
    () => recipients.filter((r) => r.channel === "TELEGRAM" && r.active).length,
    [recipients],
  );
  const activeEmailCount = useMemo(
    () => recipients.filter((r) => r.channel === "EMAIL" && r.active).length,
    [recipients],
  );

  return {
    // Filter / options state
    currentMonth,
    selectedMonth,
    selectMonth,
    monthsCount,
    setMonthsCount,
    topDiseases,
    setTopDiseases,
    showAdvancedCompare,
    setShowAdvancedCompare,
    compareMonth,
    setCompareMonth,
    compareMonthsCount,
    setCompareMonthsCount,

    // Report & insight state
    report,
    loadingReport,
    reportError,
    viewMode,
    setViewMode,
    parsedFull,
    effectiveSummary,
    disclaimerText: AI_REPORT_DISCLAIMER,
    pollTimedOut,
    checkingStatus,

    // Baseline monthly metrics
    monthlyMetrics,
    loadingMetrics,
    metricsError,

    // History
    history,
    loadingHistory,
    historyError,

    // Trigger, refresh & download
    refreshing,
    triggering,
    triggerFeedback,
    cooldownRemainingMs,
    isInCooldown,
    downloading,
    downloadFallback,
    dismissDownloadFallback,
    handleTrigger,
    handleDownload,
    handleRefreshAll,
    handleCheckPendingStatus,
    retryReport,
    retryMetrics,
    retryHistory,
    retryRecipients,

    // Recipients CRUD
    recipients,
    loadingRecipients,
    recipientsError,
    activeTelegramCount,
    activeEmailCount,
    recipientFormOpen,
    editingRecipientId,
    recipientChannel,
    setRecipientChannel,
    recipientDestination,
    setRecipientDestination,
    recipientLabel,
    setRecipientLabel,
    recipientActive,
    setRecipientActive,
    recipientFormError,
    savingRecipient,
    busyRecipientId,
    confirmDeleteId,
    setConfirmDeleteId,
    openCreateRecipientForm,
    openEditRecipientForm,
    closeRecipientForm,
    handleSaveRecipient,
    handleToggleRecipientActive,
    handleDeleteRecipient,
  };
}
