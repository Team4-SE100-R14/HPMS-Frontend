import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AI_REPORT_COOLDOWN_MS,
  AI_REPORT_DEFAULT_MONTHS_COUNT,
  AI_REPORT_DEFAULT_TOP_DISEASES,
  AI_REPORT_DISCLAIMER,
  AI_REPORT_MAX_MONTHS_COUNT,
  AI_REPORT_MAX_TOP_DISEASES,
  AI_REPORT_MIN_MONTHS_COUNT,
  AI_REPORT_MIN_TOP_DISEASES,
  aiReportService,
  formatCooldownRemaining,
  formatMonthLabelVi,
  getCurrentHospitalMonth,
  getDefaultAiReportMonth,
  getRecentAiReportMonths,
  isSafeAiReportDownloadUrl,
  parseAiInsightFull,
  validateAiReportRecipientInput,
} from "@/services/aiReportService"
import { ApiError, isAbortError } from "@/services/apiError"
import Button from "@/components/ui/Button"
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bed,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Info,
  Mail,
  MessageSquareText,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "@/components/ui/Icon"
import TextInput from "@/components/ui/TextInput"
import type { AuthUser } from "@/types/account"
import type {
  AiReportChannel,
  AiReportDetailResponse,
  AiReportRecipientResponse,
  MonthlyMetricsReportResponse,
} from "@/types/analytics"
import {
  formatAuditTimestamp,
  formatDaysVi,
  formatIntegerVi,
  formatPercentVi,
  formatReportError,
} from "@/utils/reports"
import {
  EmptyReport,
  FILTER_CONTROL,
  ReportFilterBar,
  ReportKpi,
  ReportLoadingState,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "./ReportParts"

const COOLDOWN_STORAGE_KEY = "hpms.aiReport.cooldowns.v1"
const POLL_INTERVAL_MS = 6_000
const MAX_POLL_DURATION_MS = 5 * 60 * 1000
const HISTORY_MONTH_COUNT = 6

type ReportViewMode = "summary" | "full"

interface HistoryEntry {
  month: string
  report: AiReportDetailResponse | null
}

function readStoredCooldowns(): Record<string, number> {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.sessionStorage.getItem(COOLDOWN_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {}
    }
    const now = Date.now()
    const cleaned: Record<string, number> = {}
    for (const [month, ts] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof ts === "number" && Number.isFinite(ts) && ts > now) {
        cleaned[month] = ts
      }
    }
    return cleaned
  } catch {
    return {}
  }
}

function writeStoredCooldowns(map: Record<string, number>): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

interface StatusBadgeMeta {
  label: string
  description: string
  badgeClass: string
  bannerClass: string
  tone: "pending" | "verified" | "failed" | "unavailable"
}

function getFactCheckStatusMeta(status: string | null | undefined): StatusBadgeMeta {
  switch ((status ?? "").toUpperCase()) {
    case "VERIFIED":
      return {
        label: "Fact-check đạt · Đã xác minh",
        description:
          "Số liệu trích dẫn trong báo cáo AI đã vượt qua bước đối chiếu tự động và sẵn sàng sử dụng tham khảo.",
        badgeClass:
          "border-sptt-stable-border/50 bg-sptt-stable-bg text-sptt-stable",
        bannerClass:
          "border-sptt-stable-border/40 bg-sptt-stable-bg/60 text-sptt-stable",
        tone: "verified",
      }
    case "FAILED":
      return {
        label: "Fact-check không đạt",
        description:
          "Bản nháp AI không vượt qua bước kiểm chứng độ chính xác số liệu. Vui lòng đối chiếu bảng số liệu chuẩn bên dưới hoặc chạy lại sau thời gian hồi.",
        badgeClass: "border-sptt-red-border/50 bg-sptt-red-bg text-sptt-red",
        bannerClass:
          "border-sptt-red-border/40 bg-sptt-red-bg/70 text-sptt-red",
        tone: "failed",
      }
    case "AI_UNAVAILABLE":
      return {
        label: "AI tạm không khả dụng",
        description:
          "Không thể kết nối dịch vụ tổng hợp AI ở thời điểm kích hoạt. Hệ thống vẫn giữ đầy đủ số liệu thống kê chuẩn của tháng.",
        badgeClass:
          "border-sptt-yellow-border/50 bg-sptt-yellow-bg text-sptt-yellow",
        bannerClass:
          "border-sptt-yellow-border/45 bg-sptt-yellow-bg/70 text-sptt-yellow",
        tone: "unavailable",
      }
    case "PENDING":
    default:
      return {
        label: "Đang chạy & kiểm tra số liệu",
        description:
          "Đường ống AI (trích xuất dữ liệu, tổng hợp Bedrock, kiểm chứng số liệu & gửi thông báo) đang xử lý. Trạng thái sẽ tự động cập nhật.",
        badgeClass:
          "border-brand-primary/40 bg-brand-surface text-brand-deep",
        bannerClass:
          "border-brand-primary/35 bg-brand-surface/70 text-brand-deep",
        tone: "pending",
      }
  }
}

function StatusIcon({ tone }: { tone: StatusBadgeMeta["tone"] }) {
  if (tone === "verified") {
    return <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
  }
  if (tone === "failed") {
    return <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
  }
  if (tone === "unavailable") {
    return <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
  }
  return <Clock aria-hidden="true" className="size-4 shrink-0 animate-pulse" />
}

export default function AiReportPanel({
  user,
  onNotify,
}: {
  user: AuthUser
  onNotify: (message: string, variant?: "success" | "error") => void
}) {
  const currentMonth = useMemo(() => getCurrentHospitalMonth(), [])
  const defaultMonth = useMemo(() => getDefaultAiReportMonth(), [])
  const recentMonths = useMemo(
    () => getRecentAiReportMonths(HISTORY_MONTH_COUNT),
    [],
  )

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth)
  const [monthsCount, setMonthsCount] = useState<number>(
    AI_REPORT_DEFAULT_MONTHS_COUNT,
  )
  const [topDiseases, setTopDiseases] = useState<number>(
    AI_REPORT_DEFAULT_TOP_DISEASES,
  )
  const [showAdvancedCompare, setShowAdvancedCompare] = useState(false)
  const [compareMonth, setCompareMonth] = useState<string>("")
  const [compareMonthsCount, setCompareMonthsCount] = useState<number>(
    AI_REPORT_DEFAULT_MONTHS_COUNT,
  )

  const [report, setReport] = useState<AiReportDetailResponse | null>(null)
  const [loadingReport, setLoadingReport] = useState(true)
  const [reportError, setReportError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ReportViewMode>("full")

  const [monthlyMetrics, setMonthlyMetrics] =
    useState<MonthlyMetricsReportResponse | null>(null)
  const [loadingMetrics, setLoadingMetrics] = useState(false)

  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)

  const [triggering, setTriggering] = useState(false)
  const [triggerFeedback, setTriggerFeedback] = useState<{
    tone: "info" | "warning" | "error"
    message: string
  } | null>(null)
  const [disclaimerText, setDisclaimerText] = useState<string>(
    AI_REPORT_DISCLAIMER,
  )

  const [cooldowns, setCooldowns] = useState<Record<string, number>>(() =>
    readStoredCooldowns(),
  )
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const [downloading, setDownloading] = useState(false)

  // Recipients management state
  const [recipients, setRecipients] = useState<AiReportRecipientResponse[]>([])
  const [loadingRecipients, setLoadingRecipients] = useState(true)
  const [recipientsError, setRecipientsError] = useState<string | null>(null)
  const [recipientFormOpen, setRecipientFormOpen] = useState(false)
  const [editingRecipientId, setEditingRecipientId] = useState<string | null>(
    null,
  )
  const [recipientChannel, setRecipientChannel] =
    useState<AiReportChannel>("TELEGRAM")
  const [recipientDestination, setRecipientDestination] = useState("")
  const [recipientLabel, setRecipientLabel] = useState("")
  const [recipientActive, setRecipientActive] = useState(true)
  const [recipientFormError, setRecipientFormError] = useState<string | null>(
    null,
  )
  const [savingRecipient, setSavingRecipient] = useState(false)
  const [busyRecipientId, setBusyRecipientId] = useState<string | null>(null)

  const pollStartedAtRef = useRef<number>(0)

  const cooldownUntilMs = cooldowns[selectedMonth] ?? 0
  const cooldownRemainingMs = Math.max(0, cooldownUntilMs - nowMs)
  const isInCooldown = cooldownRemainingMs > 0

  // Tick every second while any cooldown is active
  useEffect(() => {
    const hasActiveCooldown = Object.values(cooldowns).some(
      (ts) => ts > Date.now(),
    )
    if (!hasActiveCooldown) return

    const timer = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      setCooldowns((prev) => {
        let changed = false
        const next: Record<string, number> = {}
        for (const [m, ts] of Object.entries(prev)) {
          if (ts > current) {
            next[m] = ts
          } else {
            changed = true
          }
        }
        if (changed) {
          writeStoredCooldowns(next)
          return next
        }
        return prev
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [cooldowns])

  const setMonthCooldown = useCallback((month: string, untilMs: number) => {
    setNowMs(Date.now())
    setCooldowns((prev) => {
      const next = { ...prev, [month]: untilMs }
      writeStoredCooldowns(next)
      return next
    })
  }, [])

  const loadMonthData = useCallback(
    async (month: string, signal?: AbortSignal) => {
      setLoadingReport(true)
      setLoadingMetrics(true)
      setReportError(null)

      const [reportResult, metricsResult] = await Promise.allSettled([
        aiReportService.findAiReportByMonth(month, { signal }),
        aiReportService.getMonthlyData(
          { months: [month], topDiseases },
          { signal },
        ),
      ])

      if (signal?.aborted) return

      if (reportResult.status === "fulfilled") {
        setReport(reportResult.value)
        if (reportResult.value?.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now()
        }
      } else if (!isAbortError(reportResult.reason)) {
        setReport(null)
        setReportError(
          formatReportError(
            reportResult.reason,
            "Không thể tải trạng thái báo cáo AI của tháng đã chọn.",
          ),
        )
      }
      setLoadingReport(false)

      if (metricsResult.status === "fulfilled") {
        setMonthlyMetrics(metricsResult.value)
      } else if (!isAbortError(metricsResult.reason)) {
        setMonthlyMetrics(null)
      }
      setLoadingMetrics(false)
    },
    [topDiseases],
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    Promise.allSettled([
      aiReportService.findAiReportByMonth(selectedMonth, {
        signal: controller.signal,
      }),
      aiReportService.getMonthlyData(
        { months: [selectedMonth], topDiseases },
        { signal: controller.signal },
      ),
    ]).then(([reportResult, metricsResult]) => {
      if (!active || controller.signal.aborted) return

      if (reportResult.status === "fulfilled") {
        setReport(reportResult.value)
        setReportError(null)
        if (reportResult.value?.factCheckStatus === "PENDING") {
          pollStartedAtRef.current = Date.now()
        }
      } else if (!isAbortError(reportResult.reason)) {
        setReport(null)
        setReportError(
          formatReportError(
            reportResult.reason,
            "Không thể tải trạng thái báo cáo AI của tháng đã chọn.",
          ),
        )
      }
      setLoadingReport(false)

      if (metricsResult.status === "fulfilled") {
        setMonthlyMetrics(metricsResult.value)
      } else if (!isAbortError(metricsResult.reason)) {
        setMonthlyMetrics(null)
      }
      setLoadingMetrics(false)
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [selectedMonth, topDiseases])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    Promise.all(
      recentMonths.map(async (month): Promise<HistoryEntry> => {
        try {
          const detail = await aiReportService.findAiReportByMonth(month, {
            signal: controller.signal,
          })
          return { month, report: detail }
        } catch {
          return { month, report: null }
        }
      }),
    ).then((results) => {
      if (active && !controller.signal.aborted) {
        setHistory(results)
        setLoadingHistory(false)
      }
    })

    aiReportService
      .listRecipients({ signal: controller.signal })
      .then((items) => {
        if (active && !controller.signal.aborted) {
          setRecipients(items)
          setRecipientsError(null)
          setLoadingRecipients(false)
        }
      })
      .catch((error: unknown) => {
        if (active && !isAbortError(error) && !controller.signal.aborted) {
          setRecipientsError(
            formatReportError(
              error,
              "Không thể tải danh sách người nhận báo cáo AI.",
            ),
          )
          setLoadingRecipients(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [recentMonths])

  // Auto-poll while current report is PENDING
  const pendingReportId =
    report?.factCheckStatus === "PENDING" ? report.reportId : null

  useEffect(() => {
    if (!pendingReportId) return

    const startedAt = pollStartedAtRef.current || Date.now()
    pollStartedAtRef.current = startedAt

    let active = true
    const controller = new AbortController()

    const timer = window.setInterval(async () => {
      if (!active) return
      if (Date.now() - startedAt > MAX_POLL_DURATION_MS) {
        window.clearInterval(timer)
        return
      }
      try {
        const latest = await aiReportService.getAiReportById(pendingReportId, {
          signal: controller.signal,
        })
        if (!active) return
        setReport(latest)
        if (latest.factCheckStatus !== "PENDING") {
          window.clearInterval(timer)
          setHistory((prev) =>
            prev.map((entry) =>
              entry.month === latest.reportMonth
                ? { ...entry, report: latest }
                : entry,
            ),
          )
          if (latest.factCheckStatus === "VERIFIED") {
            onNotify(
              `Báo cáo AI tháng ${latest.reportMonth} đã vượt qua bước fact-check và sẵn sàng xem.`,
              "success",
            )
          } else if (latest.factCheckStatus === "FAILED") {
            onNotify(
              `Báo cáo AI tháng ${latest.reportMonth} không đạt kiểm tra fact-check.`,
              "error",
            )
          }
        }
      } catch {
        // Keep polling quietly on transient network blips.
      }
    }, POLL_INTERVAL_MS)

    return () => {
      active = false
      controller.abort()
      window.clearInterval(timer)
    }
  }, [pendingReportId, onNotify])

  const handleTrigger = async () => {
    if (triggering || isInCooldown) return
    if (selectedMonth > currentMonth) {
      setTriggerFeedback({
        tone: "error",
        message: "Không thể tạo báo cáo AI cho tháng trong tương lai.",
      })
      return
    }
    if (
      showAdvancedCompare &&
      compareMonth &&
      compareMonth > currentMonth
    ) {
      setTriggerFeedback({
        tone: "error",
        message: "Tháng đối chiếu không được nằm trong tương lai.",
      })
      return
    }

    setTriggering(true)
    setTriggerFeedback(null)

    try {
      const response = await aiReportService.triggerAiReport({
        month: selectedMonth,
        monthsCount,
        topDiseases,
        compareMonth: showAdvancedCompare && compareMonth ? compareMonth : undefined,
        compareMonthsCount:
          showAdvancedCompare && compareMonth ? compareMonthsCount : undefined,
      })

      const parsedCooldown = Date.parse(response.cooldownUntil)
      setMonthCooldown(
        response.reportMonth || selectedMonth,
        Number.isFinite(parsedCooldown)
          ? parsedCooldown
          : Date.now() + AI_REPORT_COOLDOWN_MS,
      )

      if (response.disclaimer?.trim()) {
        setDisclaimerText(response.disclaimer.trim())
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
      }
      setReport(optimisticDetail)
      setReportError(null)
      pollStartedAtRef.current = Date.now()

      setHistory((prev) =>
        prev.map((entry) =>
          entry.month === response.reportMonth
            ? { ...entry, report: optimisticDetail }
            : entry,
        ),
      )

      if (response.webhookDispatched) {
        const msg = `Đã kích hoạt đường ống báo cáo AI cho ${formatMonthLabelVi(response.reportMonth)} (mã ${response.reportId}). Hệ thống đang phân tích và sẽ tự động cập nhật trạng thái.`
        setTriggerFeedback({ tone: "info", message: msg })
        onNotify(msg, "success")
      } else {
        const fallbackMsg =
          response.message ||
          "Dịch vụ AI tạm thời không khả dụng. Đang hiển thị số liệu thống kê chuẩn."
        setTriggerFeedback({ tone: "warning", message: fallbackMsg })
        onNotify(fallbackMsg, "error")
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 429 || error.errorCode === "RPT_015")
      ) {
        const friendly429 =
          "Báo cáo AI cho tháng này vừa được kích hoạt trong vòng 15 phút gần đây (HTTP 429). Vui lòng chờ hết thời gian hồi trước khi tạo lại."
        setTriggerFeedback({ tone: "warning", message: friendly429 })
        if (!isInCooldown) {
          setMonthCooldown(selectedMonth, Date.now() + AI_REPORT_COOLDOWN_MS)
        }
        onNotify(friendly429, "error")
      } else {
        const message = formatReportError(
          error,
          "Không thể kích hoạt báo cáo AI. Vui lòng thử lại.",
        )
        setTriggerFeedback({ tone: "error", message })
        onNotify(message, "error")
      }
    } finally {
      setTriggering(false)
    }
  }

  const handleDownload = async () => {
    if (!report || !report.downloadable || downloading) return
    setDownloading(true)
    try {
      const { url } = await aiReportService.getAiReportDownloadUrl(
        report.reportId,
      )
      if (!isSafeAiReportDownloadUrl(url)) {
        throw new Error("Liên kết tải báo cáo không hợp lệ.")
      }
      window.open(url, "_blank", "noopener,noreferrer")
      onNotify("Đã mở liên kết tải báo cáo AI đã xác minh.", "success")
    } catch (error) {
      onNotify(
        formatReportError(
          error,
          "Không thể tạo liên kết tải báo cáo đã xác minh.",
        ),
        "error",
      )
    } finally {
      setDownloading(false)
    }
  }

  const handleRefreshStatus = async () => {
    if (report?.reportId) {
      try {
        const latest = await aiReportService.getAiReportById(report.reportId)
        setReport(latest)
        setHistory((prev) =>
          prev.map((entry) =>
            entry.month === latest.reportMonth
              ? { ...entry, report: latest }
              : entry,
          ),
        )
        onNotify("Đã cập nhật trạng thái mới nhất của báo cáo AI.", "success")
        return
      } catch {
        // Fall through to full reload
      }
    }
    await loadMonthData(selectedMonth)
  }

  const openCreateRecipientForm = () => {
    setEditingRecipientId(null)
    setRecipientChannel("TELEGRAM")
    setRecipientDestination("")
    setRecipientLabel("")
    setRecipientActive(true)
    setRecipientFormError(null)
    setRecipientFormOpen(true)
  }

  const openEditRecipientForm = (item: AiReportRecipientResponse) => {
    setEditingRecipientId(item.recipientId)
    setRecipientChannel(item.channel)
    setRecipientDestination(item.destination)
    setRecipientLabel(item.label ?? "")
    setRecipientActive(item.active)
    setRecipientFormError(null)
    setRecipientFormOpen(true)
  }

  const closeRecipientForm = () => {
    setRecipientFormOpen(false)
    setEditingRecipientId(null)
    setRecipientFormError(null)
  }

  const handleSaveRecipient = async (e: React.FormEvent) => {
    e.preventDefault()
    const validationError = validateAiReportRecipientInput(
      recipientChannel,
      recipientDestination,
    )
    if (validationError) {
      setRecipientFormError(validationError)
      return
    }

    setSavingRecipient(true)
    setRecipientFormError(null)
    try {
      const payload = {
        channel: recipientChannel,
        destination: recipientDestination.trim(),
        label: recipientLabel.trim() || null,
        active: recipientActive,
      }
      if (editingRecipientId) {
        const updated = await aiReportService.updateRecipient(
          editingRecipientId,
          payload,
        )
        setRecipients((prev) =>
          prev.map((r) =>
            r.recipientId === updated.recipientId ? updated : r,
          ),
        )
        onNotify("Đã cập nhật người nhận báo cáo AI.", "success")
      } else {
        const created = await aiReportService.createRecipient(payload)
        setRecipients((prev) => [...prev, created])
        onNotify("Đã thêm người nhận báo cáo AI mới.", "success")
      }
      closeRecipientForm()
    } catch (error) {
      setRecipientFormError(
        formatReportError(error, "Không thể lưu thông tin người nhận."),
      )
    } finally {
      setSavingRecipient(false)
    }
  }

  const handleToggleRecipientActive = async (item: AiReportRecipientResponse) => {
    if (busyRecipientId) return
    setBusyRecipientId(item.recipientId)
    try {
      const updated = await aiReportService.updateRecipient(item.recipientId, {
        channel: item.channel,
        destination: item.destination,
        label: item.label,
        active: !item.active,
      })
      setRecipients((prev) =>
        prev.map((r) => (r.recipientId === updated.recipientId ? updated : r)),
      )
      onNotify(
        updated.active
          ? "Đã bật nhận báo cáo cho địa chỉ này."
          : "Đã tạm dừng gửi báo cáo cho địa chỉ này.",
        "success",
      )
    } catch (error) {
      onNotify(
        formatReportError(error, "Không thể thay đổi trạng thái người nhận."),
        "error",
      )
    } finally {
      setBusyRecipientId(null)
    }
  }

  const handleDeleteRecipient = async (item: AiReportRecipientResponse) => {
    if (busyRecipientId) return
    setBusyRecipientId(item.recipientId)
    try {
      await aiReportService.deleteRecipient(item.recipientId)
      setRecipients((prev) =>
        prev.filter((r) => r.recipientId !== item.recipientId),
      )
      onNotify("Đã xóa người nhận khỏi danh sách gửi báo cáo AI.", "success")
    } catch (error) {
      onNotify(
        formatReportError(error, "Không thể xóa người nhận báo cáo AI."),
        "error",
      )
    } finally {
      setBusyRecipientId(null)
    }
  }

  const parsedFull = useMemo(
    () => parseAiInsightFull(report?.aiInsightFull),
    [report?.aiInsightFull],
  )
  const effectiveSummary =
    report?.aiInsightSummary?.trim() || parsedFull.executiveSummary || null
  const statusMeta = report
    ? getFactCheckStatusMeta(report.factCheckStatus)
    : null
  const primaryMonthMetrics = monthlyMetrics?.months?.[0] ?? null
  const activeTelegramCount = recipients.filter(
    (r) => r.channel === "TELEGRAM" && r.active,
  ).length
  const activeEmailCount = recipients.filter(
    (r) => r.channel === "EMAIL" && r.active,
  ).length

  if (user.role !== "admin") return null

  return (
    <div className="space-y-6">
      {/* Header + Primary Trigger CTA */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-primary/30 bg-brand-surface px-2.5 py-0.5 font-heading text-xs font-semibold text-brand-deep">
            <Sparkles aria-hidden="true" className="size-3.5" />
            <span>Chỉ dành cho Quản trị viên</span>
          </div>
          <h1 className="mt-2 font-heading text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
            Báo cáo phân tích điều hành AI
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-text-muted">
            Kích hoạt tổng hợp báo cáo vận hành tháng bằng AI, theo dõi trạng
            thái kiểm chứng số liệu (fact-check), xem bản tóm tắt / chi tiết và
            quản lý danh sách nhận báo cáo qua Telegram &amp; Email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={loadingReport}
            onClick={() => void handleRefreshStatus()}
            className="inline-flex items-center gap-2"
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${loadingReport ? "animate-spin" : ""}`}
            />
            Làm mới
          </Button>
          <Button
            variant="primary"
            disabled={triggering || isInCooldown}
            onClick={() => void handleTrigger()}
            className="inline-flex items-center gap-2"
          >
            {isInCooldown ? (
              <>
                <Clock aria-hidden="true" className="size-4" />
                Chờ hồi {formatCooldownRemaining(cooldownRemainingMs)}
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" className="size-4" />
                {triggering ? "Đang kích hoạt..." : "Tạo báo cáo AI"}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Filter & Trigger Options Bar */}
      <ReportFilterBar>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="ai-report-month"
              className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
            >
              Tháng đánh giá
            </label>
            <input
              id="ai-report-month"
              type="month"
              max={currentMonth}
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedMonth(e.target.value)
                  setTriggerFeedback(null)
                }
              }}
              className={FILTER_CONTROL}
            />
          </div>

          <div>
            <label
              htmlFor="ai-report-months-count"
              className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
            >
              Cửa sổ phân tích (1–12 tháng)
            </label>
            <select
              id="ai-report-months-count"
              value={monthsCount}
              onChange={(e) => setMonthsCount(Number(e.target.value))}
              className={FILTER_CONTROL}
            >
              {Array.from(
                {
                  length:
                    AI_REPORT_MAX_MONTHS_COUNT - AI_REPORT_MIN_MONTHS_COUNT + 1,
                },
                (_, i) => AI_REPORT_MIN_MONTHS_COUNT + i,
              ).map((n) => (
                <option key={n} value={n}>
                  {n} tháng{n === AI_REPORT_DEFAULT_MONTHS_COUNT ? " (mặc định)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ai-report-top-diseases"
              className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
            >
              Top bệnh lý ICD-10 (1–15)
            </label>
            <select
              id="ai-report-top-diseases"
              value={topDiseases}
              onChange={(e) => setTopDiseases(Number(e.target.value))}
              className={FILTER_CONTROL}
            >
              {Array.from(
                {
                  length:
                    AI_REPORT_MAX_TOP_DISEASES - AI_REPORT_MIN_TOP_DISEASES + 1,
                },
                (_, i) => AI_REPORT_MIN_TOP_DISEASES + i,
              ).map((n) => (
                <option key={n} value={n}>
                  Top {n} bệnh lý{n === AI_REPORT_DEFAULT_TOP_DISEASES ? " (mặc định)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() => setShowAdvancedCompare((prev) => !prev)}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-subsurface/60 px-3 font-heading text-xs font-semibold text-text-secondary transition-colors hover:bg-subsurface hover:text-text-primary"
            >
              <span>
                {showAdvancedCompare
                  ? "Ẩn kỳ đối chiếu tùy chỉnh"
                  : "+ So sánh kỳ đối chiếu"}
              </span>
            </button>
          </div>
        </div>

        {showAdvancedCompare && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="ai-report-compare-month"
                className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
              >
                Tháng đối chiếu (tùy chọn)
              </label>
              <input
                id="ai-report-compare-month"
                type="month"
                max={currentMonth}
                value={compareMonth}
                onChange={(e) => setCompareMonth(e.target.value)}
                className={FILTER_CONTROL}
              />
            </div>
            <div>
              <label
                htmlFor="ai-report-compare-months-count"
                className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
              >
                Số tháng kỳ đối chiếu
              </label>
              <select
                id="ai-report-compare-months-count"
                value={compareMonthsCount}
                onChange={(e) => setCompareMonthsCount(Number(e.target.value))}
                disabled={!compareMonth}
                className={`${FILTER_CONTROL} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {Array.from(
                  {
                    length:
                      AI_REPORT_MAX_MONTHS_COUNT -
                      AI_REPORT_MIN_MONTHS_COUNT +
                      1,
                  },
                  (_, i) => AI_REPORT_MIN_MONTHS_COUNT + i,
                ).map((n) => (
                  <option key={n} value={n}>
                    {n} tháng
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end sm:col-span-2">
              <p className="text-xs leading-5 text-text-muted">
                Chọn kỳ đối chiếu để AI so sánh biến động KPI giữa hai giai đoạn
                (ví dụ cùng kỳ năm trước). Để trống nếu chỉ cần phân tích cửa sổ
                hiện tại.
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-text-muted">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Kênh gửi tự động đang bật:{" "}
              <strong className="font-mono text-text-primary">
                {activeTelegramCount} Telegram
              </strong>
              {" · "}
              <strong className="font-mono text-text-primary">
                {activeEmailCount} Email
              </strong>
            </span>
          </div>
          {isInCooldown && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sptt-yellow-border/50 bg-sptt-yellow-bg px-2.5 py-0.5 font-mono font-semibold text-sptt-yellow">
              <Clock aria-hidden="true" className="size-3.5" />
              Thời gian hồi cho {selectedMonth}:{" "}
              {formatCooldownRemaining(cooldownRemainingMs)}
            </span>
          )}
        </div>
      </ReportFilterBar>

      {/* Trigger feedback / 429 Cooldown notice */}
      {triggerFeedback && (
        <div
          role={triggerFeedback.tone === "error" ? "alert" : "status"}
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
            triggerFeedback.tone === "error"
              ? "border-sptt-red-border/50 bg-sptt-red-bg text-sptt-red"
              : triggerFeedback.tone === "warning"
                ? "border-sptt-yellow-border/50 bg-sptt-yellow-bg text-sptt-yellow"
                : "border-brand-primary/35 bg-brand-surface text-brand-deep"
          }`}
        >
          {triggerFeedback.tone === "error" ? (
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          ) : triggerFeedback.tone === "warning" ? (
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          ) : (
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          )}
          <div className="flex-1 leading-6">{triggerFeedback.message}</div>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setTriggerFeedback(null)}
            className="cursor-pointer rounded p-0.5 opacity-75 hover:opacity-100"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {/* Mandatory AI Disclaimer (always displayed per SRS REQ-REPORT-07) */}
      <section
        aria-label="Tuyên bố miễn trừ trách nhiệm AI"
        className="flex items-start gap-3 rounded-xl border border-sptt-yellow-border/45 bg-sptt-yellow-bg/65 px-4 py-3.5 text-xs leading-5 text-text-primary"
      >
        <ShieldAlert
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-sptt-yellow"
        />
        <div>
          <div className="font-heading font-bold text-sptt-yellow">
            Lưu ý miễn trừ trách nhiệm trí tuệ nhân tạo (Bắt buộc)
          </div>
          <p className="mt-0.5 text-text-secondary">{disclaimerText}</p>
        </div>
      </section>

      {/* Main AI Report Content */}
      {loadingReport ? (
        <ReportLoadingState message="Đang tải báo cáo AI từ máy chủ..." />
      ) : reportError ? (
        <section
          role="alert"
          className="rounded-xl border border-sptt-red-border/50 bg-sptt-red-bg/60 p-6 text-center"
        >
          <AlertCircle
            aria-hidden="true"
            className="mx-auto size-8 text-sptt-red"
          />
          <h2 className="mt-3 font-heading text-base font-bold text-sptt-red">
            Không thể tải báo cáo AI
          </h2>
          <p className="mt-1.5 text-sm text-text-secondary">{reportError}</p>
          <div className="mt-4">
            <Button
              variant="secondary"
              onClick={() => void loadMonthData(selectedMonth)}
            >
              Thử tải lại
            </Button>
          </div>
        </section>
      ) : !report ? (
        <EmptyReport
          icon="sparkles"
          message={`Chưa có báo cáo AI nào được tạo cho ${formatMonthLabelVi(selectedMonth)}. Nhấn "Tạo báo cáo AI" ở góc trên để kích hoạt đường ống phân tích và nhận kết quả qua giao diện cũng như Telegram/Email.`}
        />
      ) : (
        <ReportPanel
          title={`Kết quả phân tích AI — ${formatMonthLabelVi(report.reportMonth)}`}
          subtitle={`Mã chạy: ${report.reportId}${report.comparisonPeriod ? ` · Kỳ so sánh: ${report.comparisonPeriod}` : ""} · Ghi nhận lúc ${formatAuditTimestamp(report.generatedAt)}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {statusMeta && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-heading text-xs font-semibold ${statusMeta.badgeClass}`}
                >
                  <StatusIcon tone={statusMeta.tone} />
                  {statusMeta.label}
                </span>
              )}
              {report.downloadable && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={downloading}
                  onClick={() => void handleDownload()}
                  className="inline-flex items-center gap-1.5"
                >
                  <Download aria-hidden="true" className="size-3.5" />
                  {downloading ? "Đang tạo link..." : "Tải báo cáo gốc"}
                </Button>
              )}
            </div>
          }
        >
          <div className="space-y-5 p-5">
            {/* Status description banner */}
            {statusMeta && (
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs leading-5 ${statusMeta.bannerClass}`}
              >
                <div className="flex items-start gap-2.5">
                  <StatusIcon tone={statusMeta.tone} />
                  <span>{statusMeta.description}</span>
                </div>
                {report.factCheckStatus === "PENDING" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRefreshStatus()}
                    className="inline-flex items-center gap-1.5"
                  >
                    <RefreshCw aria-hidden="true" className="size-3.5" />
                    Kiểm tra ngay
                  </Button>
                )}
              </div>
            )}

            {/* View mode toggle (Summary vs Full report) */}
            {(effectiveSummary ||
              parsedFull.highlights.length > 0 ||
              parsedFull.alerts.length > 0 ||
              parsedFull.rawText) && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
                  <div
                    role="tablist"
                    aria-label="Chế độ xem nội dung báo cáo AI"
                    className="inline-flex rounded-lg border border-border-subtle bg-subsurface p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === "summary"}
                      onClick={() => setViewMode("summary")}
                      className={`cursor-pointer rounded-md px-3 py-1.5 font-heading text-xs font-semibold transition-colors ${
                        viewMode === "summary"
                          ? "bg-surface text-brand-deep shadow-clinical-xs"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      Tóm tắt điều hành
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === "full"}
                      onClick={() => setViewMode("full")}
                      className={`cursor-pointer rounded-md px-3 py-1.5 font-heading text-xs font-semibold transition-colors ${
                        viewMode === "full"
                          ? "bg-surface text-brand-deep shadow-clinical-xs"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      Báo cáo đầy đủ
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
                    {report.zaloDispatchedAt && (
                      <span className="inline-flex items-center gap-1 text-sptt-stable">
                        <MessageSquareText
                          aria-hidden="true"
                          className="size-3.5"
                        />
                        Đã gửi Telegram:{" "}
                        {formatAuditTimestamp(report.zaloDispatchedAt)}
                      </span>
                    )}
                    {report.emailDispatchedAt && (
                      <span className="inline-flex items-center gap-1 text-sptt-stable">
                        <Mail aria-hidden="true" className="size-3.5" />
                        Đã gửi Email:{" "}
                        {formatAuditTimestamp(report.emailDispatchedAt)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Executive Summary card */}
                {effectiveSummary && (
                  <div className="rounded-xl border border-brand-primary/20 bg-brand-surface/35 p-4">
                    <div className="flex items-center gap-2 font-heading text-xs font-bold uppercase tracking-wide text-brand-deep">
                      <Sparkles aria-hidden="true" className="size-3.5" />
                      <span>Tóm tắt điều hành (Executive Summary)</span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-primary">
                      {effectiveSummary}
                    </p>
                  </div>
                )}

                {/* Full report sections */}
                {viewMode === "full" && (
                  <div className="space-y-4">
                    {parsedFull.highlights.length > 0 && (
                      <div className="rounded-xl border border-border-subtle bg-surface p-4">
                        <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-text-primary">
                          <ShieldCheck
                            aria-hidden="true"
                            className="size-4 text-sptt-stable"
                          />
                          Điểm nổi bật vận hành ({parsedFull.highlights.length})
                        </h3>
                        <ul className="mt-3 space-y-2.5">
                          {parsedFull.highlights.map((item, idx) => (
                            <li
                              key={`${idx}-${item.slice(0, 24)}`}
                              className="flex items-start gap-2.5 rounded-lg bg-subsurface/60 px-3.5 py-2.5 text-sm leading-6 text-text-primary"
                            >
                              <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-surface font-mono text-xs font-bold text-brand-deep">
                                {idx + 1}
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {parsedFull.alerts.length > 0 && (
                      <div className="rounded-xl border border-sptt-yellow-border/40 bg-sptt-yellow-bg/35 p-4">
                        <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-sptt-yellow">
                          <AlertTriangle
                            aria-hidden="true"
                            className="size-4"
                          />
                          Cảnh báo &amp; Đề xuất hành động (
                          {parsedFull.alerts.length})
                        </h3>
                        <ul className="mt-3 space-y-2">
                          {parsedFull.alerts.map((item, idx) => (
                            <li
                              key={`${idx}-${item.slice(0, 24)}`}
                              className="flex items-start gap-2.5 rounded-lg border border-sptt-yellow-border/25 bg-surface px-3.5 py-2.5 text-sm leading-6 text-text-primary"
                            >
                              <AlertTriangle
                                aria-hidden="true"
                                className="mt-1 size-4 shrink-0 text-sptt-yellow"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {parsedFull.rawText && (
                      <div className="rounded-xl border border-border-subtle bg-subsurface/50 p-4">
                        <h3 className="font-heading text-sm font-bold text-text-primary">
                          Nội dung chi tiết báo cáo AI
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-primary">
                          {parsedFull.rawText}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Pending placeholder when AI narrative hasn't arrived yet */}
            {report.factCheckStatus === "PENDING" &&
              !effectiveSummary &&
              !parsedFull.rawText && (
                <div className="rounded-xl border border-dashed border-brand-primary/35 bg-brand-surface/25 px-5 py-8 text-center">
                  <div className="mx-auto size-7 animate-spin rounded-full border-3 border-brand-primary/25 border-t-brand-primary" />
                  <p className="mt-3 font-heading text-sm font-semibold text-brand-deep">
                    Đang chờ đường ống AWS AI hoàn tất và gửi phản hồi...
                  </p>
                  <p className="mt-1 text-xs text-text-muted">
                    Quá trình trích xuất, tổng hợp Bedrock, kiểm chứng số liệu
                    và gửi Telegram thường mất 20–90 giây.
                  </p>
                </div>
              )}
          </div>
        </ReportPanel>
      )}

      {/* Standard Monthly Statistical Snapshot (GET /api/v1/analytics/monthly-data) */}
      {!loadingMetrics && primaryMonthMetrics && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ReportKpi
              compact
              label="Lượt khám ngoại trú"
              value={formatIntegerVi(primaryMonthMetrics.totalOutpatientVisits)}
              note={`Cấp cứu: ${formatIntegerVi(primaryMonthMetrics.emergencyVisits)} · Thường quy: ${formatIntegerVi(primaryMonthMetrics.nonEmergencyVisits)}`}
              tone="blue"
              icon={<Activity aria-hidden="true" className="size-4" />}
            />
            <ReportKpi
              compact
              label="Nhập viện / Xuất viện"
              value={`${formatIntegerVi(primaryMonthMetrics.totalInpatientAdmissions)} / ${formatIntegerVi(primaryMonthMetrics.totalInpatientDischarges)}`}
              note={`Ngày nằm TB: ${formatDaysVi(primaryMonthMetrics.averageLengthOfStayDays)}`}
              tone="green"
              icon={<Bed aria-hidden="true" className="size-4" />}
            />
            <ReportKpi
              compact
              label="Công suất giường tháng"
              value={formatPercentVi(primaryMonthMetrics.bedOccupancyRate)}
              note={`Bảo trì giường: ${formatIntegerVi(primaryMonthMetrics.bedMaintenanceEvents)} lượt`}
              tone="amber"
              icon={<Bed aria-hidden="true" className="size-4" />}
            />
            <ReportKpi
              compact
              label="Đơn thuốc khóa / Vượt cảnh báo"
              value={formatIntegerVi(primaryMonthMetrics.totalLockedPrescriptions)}
              note={`Vượt cảnh báo DDI: ${formatIntegerVi(primaryMonthMetrics.safetyOverrideCount)} ca`}
              tone={primaryMonthMetrics.safetyOverrideCount > 0 ? "red" : "default"}
              icon={<FileText aria-hidden="true" className="size-4" />}
            />
          </div>

          {primaryMonthMetrics.topDiseases.length > 0 && (
            <ReportPanel
              title={`Số liệu chuẩn đối chiếu — Top bệnh lý ICD-10 (${formatMonthLabelVi(primaryMonthMetrics.reportMonth)})`}
              subtitle="Dữ liệu tổng hợp ẩn danh dùng làm đầu vào cho đường ống AI và dự phòng khi dịch vụ AI tạm ngưng."
            >
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-subsurface">
                    {[
                      "Mã ICD-10",
                      "Tên bệnh lý",
                      "Số ca",
                      "Tỷ trọng",
                      "Biến động tháng trước",
                    ].map((h) => (
                      <th key={h} className={TH}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {primaryMonthMetrics.topDiseases.map((disease) => (
                    <tr key={disease.icd10Code} className={TR_HOVER}>
                      <td className={`${TD} font-mono font-semibold text-brand-deep`}>
                        {disease.icd10Code}
                      </td>
                      <td className={`${TD} font-medium text-text-primary`}>
                        {disease.diseaseNameVi}
                      </td>
                      <td className={`${TD} font-mono text-text-primary`}>
                        {formatIntegerVi(disease.caseCount)}
                      </td>
                      <td className={`${TD} font-mono text-text-secondary`}>
                        {formatPercentVi(disease.percentage)}
                      </td>
                      <td className={`${TD} font-mono text-xs`}>
                        {disease.changePercent === null
                          ? "—"
                          : `${disease.changePercent >= 0 ? "+" : ""}${formatPercentVi(disease.changePercent)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ReportPanel>
          )}
        </div>
      )}

      {/* Monthly History Table */}
      <ReportPanel
        title="Lịch sử báo cáo AI các tháng gần đây"
        subtitle={`Theo dõi nhanh trạng thái fact-check của ${HISTORY_MONTH_COUNT} tháng gần nhất. Chọn một tháng để xem chi tiết.`}
      >
        {loadingHistory ? (
          <div className="px-5 py-8 text-center text-sm text-text-muted">
            Đang tải lịch sử báo cáo các tháng...
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-subsurface">
                {[
                  "Tháng báo cáo",
                  "Trạng thái Fact-check",
                  "Kỳ so sánh",
                  "Thời điểm tạo",
                  "Kênh đã gửi",
                  "Thao tác",
                ].map((h) => (
                  <th key={h} className={TH}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => {
                const isSelected = entry.month === selectedMonth
                const meta = entry.report
                  ? getFactCheckStatusMeta(entry.report.factCheckStatus)
                  : null
                return (
                  <tr
                    key={entry.month}
                    className={`${TR_HOVER} ${isSelected ? "bg-brand-surface/30" : ""}`}
                  >
                    <td className={`${TD} font-heading font-semibold text-text-primary`}>
                      {formatMonthLabelVi(entry.month)}
                      <span className="ml-2 font-mono text-xs font-normal text-text-muted">
                        ({entry.month})
                      </span>
                    </td>
                    <td className={TD}>
                      {meta ? (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${meta.badgeClass}`}
                        >
                          <StatusIcon tone={meta.tone} />
                          {meta.label}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-border-strong bg-subsurface px-2.5 py-0.5 font-heading text-xs font-medium text-text-muted">
                          Chưa tạo
                        </span>
                      )}
                    </td>
                    <td className={`${TD} font-mono text-xs text-text-secondary`}>
                      {entry.report?.comparisonPeriod ?? "—"}
                    </td>
                    <td className={`${TD} font-mono text-xs text-text-secondary`}>
                      {entry.report
                        ? formatAuditTimestamp(entry.report.generatedAt)
                        : "—"}
                    </td>
                    <td className={`${TD} text-xs text-text-secondary`}>
                      {entry.report?.zaloDispatchedAt ||
                      entry.report?.emailDispatchedAt ? (
                        <div className="flex flex-wrap gap-1.5">
                          {entry.report.zaloDispatchedAt && (
                            <span className="rounded bg-sptt-stable-bg px-1.5 py-0.5 font-medium text-sptt-stable">
                              Telegram
                            </span>
                          )}
                          {entry.report.emailDispatchedAt && (
                            <span className="rounded bg-brand-surface px-1.5 py-0.5 font-medium text-brand-deep">
                              Email
                            </span>
                          )}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className={TD}>
                      <Button
                        size="sm"
                        variant={isSelected ? "primary" : "secondary"}
                        onClick={() => {
                          setSelectedMonth(entry.month)
                          setTriggerFeedback(null)
                        }}
                      >
                        {isSelected ? "Đang xem" : "Xem tháng"}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </ReportPanel>

      {/* Delivery Recipients Management (GET/POST/PUT/DELETE /api/v1/analytics/ai-report/recipients) */}
      <ReportPanel
        title="Danh sách người nhận báo cáo AI (Telegram & Email)"
        subtitle="Các địa chỉ đang bật sẽ tự động nhận báo cáo điều hành sau khi đường ống AI xác minh số liệu."
        actions={
          <Button
            size="sm"
            variant="primary"
            onClick={openCreateRecipientForm}
            className="inline-flex items-center gap-1.5"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            Thêm người nhận
          </Button>
        }
      >
        {recipientFormOpen && (
          <form
            onSubmit={(e) => void handleSaveRecipient(e)}
            className="border-b border-border-subtle bg-subsurface/45 p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-text-primary">
                {editingRecipientId
                  ? "Chỉnh sửa người nhận báo cáo AI"
                  : "Thêm người nhận báo cáo AI"}
              </h3>
              <button
                type="button"
                aria-label="Đóng biểu mẫu người nhận"
                onClick={closeRecipientForm}
                className="cursor-pointer rounded p-1 text-text-muted hover:bg-subsurface hover:text-text-primary"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="recipient-channel"
                  className="mb-1 block font-heading text-xs font-semibold text-text-secondary"
                >
                  Kênh giao nhận
                </label>
                <select
                  id="recipient-channel"
                  value={recipientChannel}
                  onChange={(e) =>
                    setRecipientChannel(e.target.value as AiReportChannel)
                  }
                  className={FILTER_CONTROL}
                >
                  <option value="TELEGRAM">Telegram (Chat ID)</option>
                  <option value="EMAIL">Email</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="recipient-destination"
                  className="mb-1 block font-heading text-xs font-semibold text-text-secondary"
                >
                  {recipientChannel === "TELEGRAM"
                    ? "Telegram Chat ID"
                    : "Địa chỉ Email"}
                </label>
                <TextInput
                  id="recipient-destination"
                  placeholder={
                    recipientChannel === "TELEGRAM"
                      ? "VD: 6048123456 hoặc -1001234567890"
                      : "VD: director@hospital.vn"
                  }
                  value={recipientDestination}
                  onChange={(e) => setRecipientDestination(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="recipient-label"
                  className="mb-1 block font-heading text-xs font-semibold text-text-secondary"
                >
                  Nhãn mô tả (tùy chọn)
                </label>
                <TextInput
                  id="recipient-label"
                  placeholder="VD: Ban Giám đốc · Nhóm điều hành"
                  value={recipientLabel}
                  onChange={(e) => setRecipientLabel(e.target.value)}
                />
              </div>

              <div className="flex items-end gap-2">
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-xs font-medium text-text-secondary">
                  <input
                    type="checkbox"
                    checked={recipientActive}
                    onChange={(e) => setRecipientActive(e.target.checked)}
                    className="size-4 accent-brand-primary"
                  />
                  Đang bật
                </label>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={savingRecipient}
                  className="h-10 flex-1"
                >
                  {savingRecipient ? "Đang lưu..." : "Lưu"}
                </Button>
              </div>
            </div>

            {recipientFormError && (
              <p role="alert" className="mt-2 text-xs font-medium text-sptt-red">
                {recipientFormError}
              </p>
            )}
          </form>
        )}

        {loadingRecipients ? (
          <div className="px-5 py-8 text-center text-sm text-text-muted">
            Đang tải danh sách người nhận...
          </div>
        ) : recipientsError ? (
          <div className="px-5 py-6 text-center text-sm text-sptt-red">
            {recipientsError}
          </div>
        ) : recipients.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-text-muted">
            Chưa có người nhận nào được cấu hình. Nhấn &ldquo;Thêm người
            nhận&rdquo; để đăng ký Telegram Chat ID hoặc Email nhận báo cáo AI.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-subsurface">
                {[
                  "Kênh",
                  "Địa chỉ / Chat ID",
                  "Nhãn",
                  "Trạng thái",
                  "Thao tác",
                ].map((h) => (
                  <th key={h} className={TH}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recipients.map((item) => {
                const isBusy = busyRecipientId === item.recipientId
                return (
                  <tr key={item.recipientId} className={TR_HOVER}>
                    <td className={TD}>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-subsurface px-2.5 py-0.5 font-heading text-xs font-semibold text-text-primary">
                        {item.channel === "TELEGRAM" ? (
                          <MessageSquareText
                            aria-hidden="true"
                            className="size-3.5 text-brand-primary"
                          />
                        ) : (
                          <Mail
                            aria-hidden="true"
                            className="size-3.5 text-brand-primary"
                          />
                        )}
                        {item.channel}
                      </span>
                    </td>
                    <td className={`${TD} font-mono text-xs text-text-primary`}>
                      {item.destination}
                    </td>
                    <td className={`${TD} text-text-secondary`}>
                      {item.label || "—"}
                    </td>
                    <td className={TD}>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleRecipientActive(item)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold transition-colors disabled:opacity-50 ${
                          item.active
                            ? "border-sptt-stable-border/50 bg-sptt-stable-bg text-sptt-stable"
                            : "border-border-strong bg-subsurface text-text-muted"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${
                            item.active
                              ? "bg-sptt-stable-border"
                              : "bg-border-strong"
                          }`}
                        />
                        {item.active ? "Đang bật" : "Tạm dừng"}
                      </button>
                    </td>
                    <td className={TD}>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => openEditRecipientForm(item)}
                          className="inline-flex items-center gap-1"
                        >
                          <Edit3 aria-hidden="true" className="size-3.5" />
                          Sửa
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => void handleDeleteRecipient(item)}
                          className="text-sptt-red hover:border-sptt-red-border"
                        >
                          Xóa
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </ReportPanel>
    </div>
  )
}
