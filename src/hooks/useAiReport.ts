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
  AiReportRecipientResponse,
  MonthlyMetricsReportResponse,
} from "@/types/analytics";
import { formatReportError } from "@/utils/reports";

const COOLDOWN_STORAGE_KEY = "hpms.aiReport.cooldowns.v1";
export const AI_REPORT_POLL_INTERVAL_MS = 6_000;
export const AI_REPORT_MAX_POLL_DURATION_MS = 5 * 60 * 1000;
export const AI_REPORT_HISTORY_MONTH_COUNT = 6;

export type AiReportViewMode = "summary" | "full";

export interface AiReportHistoryEntry {
  month: string;
  report: AiReportDetailResponse | null;
}

export interface AiReportTriggerFeedback {
  tone: "info" | "warning" | "error";
  message: string;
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

  const [report, setReport] = useState<AiReportDetailResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [reportError, setReportError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<AiReportViewMode>("full");

  const [monthlyMetrics, setMonthlyMetrics] =
    useState<MonthlyMetricsReportResponse | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);

  const [history, setHistory] = useState<AiReportHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [triggering, setTriggering] = useState(false);
  const [triggerFeedback, setTriggerFeedback] =
    useState<AiReportTriggerFeedback | null>(null);
  const [disclaimerText, setDisclaimerText] = useState<string>(
    AI_REPORT_DISCLAIMER,
  );
  const [pollTimedOut, setPollTimedOut] = useState(false);

  const [cooldowns, setCooldowns] = useState<Record<string, number>>(() =>
    readStoredAiCooldowns(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [downloading, setDownloading] = useState(false);

  // Recipients state
  const [recipients, setRecipients] = useState<AiReportRecipientResponse[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(true);
  const [recipientsError, setRecipientsError] = useState<string | null>(null);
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

  const pollStartedAtRef = useRef<number>(0);

  const cooldownUntilMs = cooldowns[selectedMonth] ?? 0;
  const cooldownRemainingMs = Math.max(0, cooldownUntilMs - nowMs);
  const isInCooldown = cooldownRemainingMs > 0;

  // Tick every second while any cooldown is active
  useEffect(() => {
    if (!enabled) return;
    const hasActiveCooldown = Object.values(cooldowns).some(
      (ts) => ts > Date.now(),
    );
    if (!hasActiveCooldown) return;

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
  }, [cooldowns, enabled]);

  const setMonthCooldown = useCallback((month: string, untilMs: number) => {
    setNowMs(Date.now());
    setCooldowns((prev) => {
      const next = { ...prev, [month]: untilMs };
      writeStoredAiCooldowns(next);
      return next;
    });
  }, []);

  const comparisonMonths = useMemo(
    () => getComparisonMonthRange(selectedMonth, monthsCount),
    [selectedMonth, monthsCount],
  );

  const loadMonthData = useCallback(
    async (month: string, signal?: AbortSignal) => {
      setLoadingReport(true);
      setLoadingMetrics(true);
      setReportError(null);
      setPollTimedOut(false);

      const monthsForMetrics = getComparisonMonthRange(month, monthsCount);
      const [reportResult, metricsResult] = await Promise.allSettled([
        aiReportService.findAiReportByMonth(month, { signal }),
        aiReportService.getMonthlyData(
          { months: monthsForMetrics, topDiseases },
          { signal },
        ),
      ]);

      if (signal?.aborted) return;

      if (reportResult.status === "fulfilled") {
        setReport(reportResult.value);
        if (reportResult.value?.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now();
        }
      } else if (!isAbortError(reportResult.reason)) {
        setReport(null);
        setReportError(
          formatReportError(
            reportResult.reason,
            "Không thể tải trạng thái báo cáo AI của tháng đã chọn.",
          ),
        );
      }
      setLoadingReport(false);

      if (metricsResult.status === "fulfilled") {
        setMonthlyMetrics(metricsResult.value);
      } else if (!isAbortError(metricsResult.reason)) {
        setMonthlyMetrics(null);
      }
      setLoadingMetrics(false);
    },
    [monthsCount, topDiseases],
  );

  // Load selected month report + multi-month baseline metrics
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    Promise.allSettled([
      aiReportService.findAiReportByMonth(selectedMonth, {
        signal: controller.signal,
      }),
      aiReportService.getMonthlyData(
        { months: comparisonMonths, topDiseases },
        { signal: controller.signal },
      ),
    ]).then(([reportResult, metricsResult]) => {
      if (!active || controller.signal.aborted) return;

      if (reportResult.status === "fulfilled") {
        setReport(reportResult.value);
        setReportError(null);
        setPollTimedOut(false);
        if (reportResult.value?.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now();
        }
      } else if (!isAbortError(reportResult.reason)) {
        setReport(null);
        setReportError(
          formatReportError(
            reportResult.reason,
            "Không thể tải trạng thái báo cáo AI của tháng đã chọn.",
          ),
        );
      }
      setLoadingReport(false);

      if (metricsResult.status === "fulfilled") {
        setMonthlyMetrics(metricsResult.value);
      } else if (!isAbortError(metricsResult.reason)) {
        setMonthlyMetrics(null);
      }
      setLoadingMetrics(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [comparisonMonths, enabled, selectedMonth, topDiseases]);

  // Load 6-month history & delivery recipients once on mount
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    Promise.all(
      recentMonths.map(async (month): Promise<AiReportHistoryEntry> => {
        try {
          const detail = await aiReportService.findAiReportByMonth(month, {
            signal: controller.signal,
          });
          return { month, report: detail };
        } catch {
          return { month, report: null };
        }
      }),
    ).then((results) => {
      if (active && !controller.signal.aborted) {
        setHistory(results);
        setLoadingHistory(false);
      }
    });

    aiReportService
      .listRecipients({ signal: controller.signal })
      .then((items) => {
        if (active && !controller.signal.aborted) {
          setRecipients(items);
          setRecipientsError(null);
          setLoadingRecipients(false);
        }
      })
      .catch((error: unknown) => {
        if (active && !isAbortError(error) && !controller.signal.aborted) {
          setRecipientsError(
            formatReportError(
              error,
              "Không thể tải danh sách người nhận báo cáo AI.",
            ),
          );
          setLoadingRecipients(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, recentMonths]);

  // Auto-poll while current report is PENDING
  const pendingReportId =
    enabled && report?.factCheckStatus === "PENDING" ? report.reportId : null;

  useEffect(() => {
    if (!pendingReportId) return;

    const startedAt = pollStartedAtRef.current || Date.now();
    pollStartedAtRef.current = startedAt;

    let active = true;
    const controller = new AbortController();

    const timer = window.setInterval(async () => {
      if (!active) return;
      if (Date.now() - startedAt > AI_REPORT_MAX_POLL_DURATION_MS) {
        window.clearInterval(timer);
        setPollTimedOut(true);
        return;
      }
      try {
        const latest = await aiReportService.getAiReportById(pendingReportId, {
          signal: controller.signal,
        });
        if (!active) return;
        setReport(latest);
        if (latest.factCheckStatus !== "PENDING") {
          window.clearInterval(timer);
          setPollTimedOut(false);
          setHistory((prev) =>
            prev.map((entry) =>
              entry.month === latest.reportMonth
                ? { ...entry, report: latest }
                : entry,
            ),
          );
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
        }
      } catch {
        // Keep polling quietly on transient network blips.
      }
    }, AI_REPORT_POLL_INTERVAL_MS);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [pendingReportId, onNotify]);

  const selectMonth = useCallback((month: string) => {
    setSelectedMonth(month);
    setTriggerFeedback(null);
    setPollTimedOut(false);
  }, []);

  const handleTrigger = useCallback(async () => {
    if (triggering || isInCooldown) return;
    if (selectedMonth > currentMonth) {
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
    setPollTimedOut(false);

    try {
      const response = await aiReportService.triggerAiReport({
        month: selectedMonth,
        monthsCount,
        topDiseases,
        compareMonth:
          showAdvancedCompare && compareMonth ? compareMonth : undefined,
        compareMonthsCount:
          showAdvancedCompare && compareMonth ? compareMonthsCount : undefined,
      });

      const parsedCooldown = Date.parse(response.cooldownUntil);
      setMonthCooldown(
        response.reportMonth || selectedMonth,
        Number.isFinite(parsedCooldown)
          ? parsedCooldown
          : Date.now() + AI_REPORT_COOLDOWN_MS,
      );

      if (response.disclaimer?.trim()) {
        setDisclaimerText(response.disclaimer.trim());
      }

      const optimisticDetail: AiReportDetailResponse = {
        reportId: response.reportId,
        reportMonth: response.reportMonth,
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
      setReport(optimisticDetail);
      setReportError(null);
      pollStartedAtRef.current = Date.now();

      setHistory((prev) =>
        prev.map((entry) =>
          entry.month === response.reportMonth
            ? { ...entry, report: optimisticDetail }
            : entry,
        ),
      );

      if (response.webhookDispatched) {
        const msg = `Đã kích hoạt đường ống báo cáo AI cho ${formatMonthLabelVi(response.reportMonth)} (mã ${response.reportId}). Hệ thống đang phân tích và sẽ tự động cập nhật trạng thái.`;
        setTriggerFeedback({ tone: "info", message: msg });
        onNotify(msg, "success");
      } else {
        const fallbackMsg =
          response.message ||
          "Dịch vụ AI tạm thời không khả dụng. Đang hiển thị số liệu thống kê chuẩn.";
        setTriggerFeedback({ tone: "warning", message: fallbackMsg });
        onNotify(fallbackMsg, "error");
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 429 || error.errorCode === "RPT_015")
      ) {
        const friendly429 =
          "Báo cáo AI cho tháng này vừa được kích hoạt trong vòng 15 phút gần đây (HTTP 429). Vui lòng chờ hết thời gian hồi trước khi tạo lại.";
        setTriggerFeedback({ tone: "warning", message: friendly429 });
        if (!isInCooldown) {
          setMonthCooldown(selectedMonth, Date.now() + AI_REPORT_COOLDOWN_MS);
        }
        onNotify(friendly429, "error");
      } else {
        const message = formatReportError(
          error,
          "Không thể kích hoạt báo cáo AI. Vui lòng thử lại.",
        );
        setTriggerFeedback({ tone: "error", message });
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
    selectedMonth,
    setMonthCooldown,
    showAdvancedCompare,
    topDiseases,
    triggering,
  ]);

  const handleDownload = useCallback(async () => {
    if (!report || !report.downloadable || downloading) return;
    setDownloading(true);
    try {
      const { url } = await aiReportService.getAiReportDownloadUrl(
        report.reportId,
      );
      if (!isSafeAiReportDownloadUrl(url)) {
        throw new Error("Liên kết tải báo cáo không hợp lệ.");
      }
      window.open(url, "_blank", "noopener,noreferrer");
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

  const handleRefreshStatus = useCallback(async () => {
    setPollTimedOut(false);
    if (report?.reportId) {
      try {
        const latest = await aiReportService.getAiReportById(report.reportId);
        setReport(latest);
        if (latest.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now();
        }
        setHistory((prev) =>
          prev.map((entry) =>
            entry.month === latest.reportMonth
              ? { ...entry, report: latest }
              : entry,
          ),
        );
        onNotify("Đã cập nhật trạng thái mới nhất của báo cáo AI.", "success");
        return;
      } catch {
        // Fall through to full reload
      }
    }
    await loadMonthData(selectedMonth);
  }, [loadMonthData, onNotify, report, selectedMonth]);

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
          setRecipients((prev) =>
            prev.map((r) =>
              r.recipientId === updated.recipientId ? updated : r,
            ),
          );
          onNotify("Đã cập nhật người nhận báo cáo AI.", "success");
        } else {
          const created = await aiReportService.createRecipient(payload);
          setRecipients((prev) => [...prev, created]);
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
        setRecipients((prev) =>
          prev.map((r) =>
            r.recipientId === updated.recipientId ? updated : r,
          ),
        );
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
        setRecipients((prev) =>
          prev.filter((r) => r.recipientId !== item.recipientId),
        );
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
    disclaimerText,
    pollTimedOut,

    // Baseline monthly metrics
    monthlyMetrics,
    loadingMetrics,

    // History
    history,
    loadingHistory,

    // Trigger & cooldown
    triggering,
    triggerFeedback,
    cooldownRemainingMs,
    isInCooldown,
    downloading,
    handleTrigger,
    handleDownload,
    handleRefreshStatus,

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
