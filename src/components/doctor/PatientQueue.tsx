import { useCallback, useEffect, useMemo, useState } from "react"
import type { AuthUser } from "@/components/layout/TopNav"
import { TopNav } from "@/components/layout/TopNav"
import Button from "@/components/ui/Button"
import { RefreshCw, Stethoscope, UserPlus } from "@/components/ui/Icon"
import { Notice } from "@/components/ui/Notice"
import Pagination from "@/components/ui/Pagination"
import {
  DEPARTMENT_EMERGENCY_CODE,
  DEPARTMENT_OUTPATIENT_CODE,
  encounterService,
  fetchAllWaitingQueuePages,
  formatDepartmentLabel,
  formatPatientGender,
  formatWaitSince,
  getErrorMessage,
  isAbortError,
  isEmergencyQueueItem,
  removeQueueItem,
  subscribeWorkstationUnlockReconnect,
  upsertQueueItem,
} from "@/services"
import type { SseConnectionState } from "@/services/sseClient"
import type { MyEncounterResponse, QueueItemResponse } from "@/types/consultation"
import { formatAuditTimestamp } from "@/utils/auditLog"

const ENCOUNTER_STATUS_LABELS: Readonly<Record<string, string>> = {
  IN_PROGRESS: "Đang khám",
  AWAITING_LAB: "Chờ kết quả CLS",
}

export default function PatientQueue({
  user,
  onLogout,
  onOpenExam,
  onOpenPrescription,
  embedded = false,
  refreshTrigger = 0,
}: {
  user: AuthUser
  onLogout: () => void
  onOpenExam: (encounterId: string, patientId: string) => void
  onOpenPrescription: () => void
  embedded?: boolean
  refreshTrigger?: number
}) {
  const [departmentFilter, setDepartmentFilter] = useState<string>("")
  const [priority, setPriority] = useState<"all" | "emergency" | "normal">(
    "all",
  )
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)

  const [myEncounters, setMyEncounters] = useState<MyEncounterResponse[]>([])
  const [waitingItems, setWaitingItems] = useState<QueueItemResponse[]>([])
  const [reloadNonce, setReloadNonce] = useState(0)
  const [settledNonce, setSettledNonce] = useState(-1)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [callingId, setCallingId] = useState<string | null>(null)
  const [streamState, setStreamState] = useState<SseConnectionState>("closed")
  const [sseReconnectTick, setSseReconnectTick] = useState(0)

  const effectiveNonce = reloadNonce + refreshTrigger
  const loading = settledNonce !== effectiveNonce

  const loadQueueAndMine = useCallback(async (signal?: AbortSignal) => {
    const [mine, queueResult] = await Promise.all([
      encounterService.getMyEncounters({ signal }),
      fetchAllWaitingQueuePages({ maxPages: 5 }),
    ])
    return { mine, queueItems: queueResult.items }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    loadQueueAndMine(controller.signal)
      .then(({ mine, queueItems }) => {
        if (!active) return
        setMyEncounters(mine)
        setWaitingItems(queueItems)
        setLoadError(null)
        setSettledNonce(effectiveNonce)
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return
        setLoadError(
          getErrorMessage(
            err,
            "Không thể tải hàng đợi khám bệnh từ máy chủ.",
          ),
        )
        setSettledNonce(effectiveNonce)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [effectiveNonce, loadQueueAndMine])

  useEffect(() => {
    return subscribeWorkstationUnlockReconnect(() => {
      setSseReconnectTick((t) => t + 1)
      setReloadNonce((n) => n + 1)
    })
  }, [])

  useEffect(() => {
    const subscription = encounterService.subscribeQueueEvents({
      onStateChange: setStreamState,
      onQueued: (item) => {
        setWaitingItems((prev) => upsertQueueItem(prev, item))
      },
      onCalled: (called) => {
        setWaitingItems((prev) => removeQueueItem(prev, called.encounterId))
      },
      onAutoLocked: (locked) => {
        setWaitingItems((prev) => removeQueueItem(prev, locked.encounterId))
        setMyEncounters((prev) =>
          prev.filter((enc) => enc.encounterId !== locked.encounterId),
        )
      },
    })
    return () => subscription.close()
  }, [sseReconnectTick])

  const filteredPatients = useMemo(() => {
    return waitingItems.filter((item) => {
      if (departmentFilter && item.departmentCode !== departmentFilter) {
        return false
      }
      const emergency = isEmergencyQueueItem(item)
      if (priority === "emergency" && !emergency) return false
      if (priority === "normal" && emergency) return false
      return true
    })
  }, [departmentFilter, priority, waitingItems])

  const totalPages = Math.max(1, Math.ceil(filteredPatients.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedPatients = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredPatients.slice(start, start + pageSize)
  }, [filteredPatients, pageSize, safePage])

  const handleCallPatient = async (item: QueueItemResponse) => {
    if (callingId) return
    setActionError(null)
    setCallingId(item.encounterId)
    try {
      const called = await encounterService.callPatient(item.encounterId)
      setWaitingItems((prev) => removeQueueItem(prev, called.encounterId))
      onOpenExam(called.encounterId, called.patientId)
    } catch (err) {
      setActionError(
        getErrorMessage(err, "Không thể gọi bệnh nhân vào khám."),
      )
    } finally {
      setCallingId(null)
    }
  }

  return (
    <div className={`${embedded ? "min-h-full" : "min-h-screen"} bg-canvas`}>
      {!embedded && (
        <TopNav
          user={user}
          onLogout={onLogout}
          title="Bác sĩ"
          actions={
            <Button
              variant="ghost"
              className="hidden border border-border-subtle bg-surface sm:block"
              onClick={onOpenPrescription}
            >
              Mở hồ sơ đang khám
            </Button>
          }
        />
      )}

      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 text-xs font-medium text-brand-deep">
              <span
                className={`h-2 w-2 rounded-full ${
                  streamState === "open" ? "bg-normal" : "bg-warning"
                }`}
              />
              {streamState === "open" ? "Trực tuyến" : "Đồng bộ định kỳ"}
            </div>
            <div className="font-display text-3xl font-bold text-text-primary">
              Hàng đợi phòng khám
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
              disabled={loading}
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
            <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-sm">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
                <UserPlus
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-5 w-5"
                />
              </span>
              <div>
                <div className="text-xs font-medium text-text-muted">
                  Đang chờ
                </div>
                <div className="font-display text-lg font-bold text-text-primary">
                  {loading
                    ? "Đang tải..."
                    : `${filteredPatients.length} bệnh nhân`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {(loadError || actionError) && (
          <Notice tone="error">{actionError || loadError}</Notice>
        )}

        {myEncounters.length > 0 && (
          <section
            aria-label="Phiên khám đang mở của tôi"
            className="overflow-hidden rounded-xl border border-brand-primary/35 bg-brand-surface/50 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-brand-primary/20 px-5 py-3.5">
              <div className="flex items-center gap-2 font-display text-base font-bold text-brand-deep">
                <Stethoscope aria-hidden="true" className="h-5 w-5" />
                Đang khám ({myEncounters.length})
              </div>
            </div>
            <div className="divide-y divide-border-subtle bg-surface">
              {myEncounters.map((enc) => (
                <div
                  key={enc.encounterId}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand-deep">
                        {enc.encounterId}
                      </span>
                      <span className="font-semibold text-text-primary">
                        {enc.patient.fullName}
                      </span>
                      <span className="text-xs text-text-secondary">
                        ({enc.patient.patientId} · {enc.patient.age} tuổi ·{" "}
                        {formatPatientGender(enc.patient.gender)})
                      </span>
                      <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-info">
                        {ENCOUNTER_STATUS_LABELS[enc.status] ?? enc.status}
                      </span>
                      {enc.issuedTransferId && (
                        <span className="rounded-full bg-warning-bg px-2.5 py-0.5 font-mono text-xs font-semibold text-warning">
                          Chuyển viện: {enc.issuedTransferId}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-text-muted">
                      Lý do khám: {enc.chiefComplaint}
                      {enc.departmentCode
                        ? ` · ${formatDepartmentLabel(enc.departmentCode)}`
                        : ""}
                      {enc.startedAt
                        ? ` · Bắt đầu ${formatAuditTimestamp(enc.startedAt)}`
                        : ""}
                    </div>
                  </div>
                  <Button
                    onClick={() =>
                      onOpenExam(enc.encounterId, enc.patient.patientId)
                    }
                  >
                    Tiếp tục khám
                  </Button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm">
          <div className="grid gap-4 border-b border-border-subtle bg-subsurface/60 p-5 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-text-secondary">
                Khoa tiếp nhận / khám
              </span>
              <select
                value={departmentFilter}
                onChange={(event) => {
                  setDepartmentFilter(event.target.value)
                  setPage(1)
                }}
                className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="">Tất cả khoa được phân công</option>
                <option value={DEPARTMENT_OUTPATIENT_CODE}>
                  {formatDepartmentLabel(DEPARTMENT_OUTPATIENT_CODE)}
                </option>
                <option value={DEPARTMENT_EMERGENCY_CODE}>
                  {formatDepartmentLabel(DEPARTMENT_EMERGENCY_CODE)}
                </option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-text-secondary">
                Lọc theo mức ưu tiên
              </span>
              <select
                value={priority}
                onChange={(event) => {
                  setPriority(
                    event.target.value as "all" | "emergency" | "normal",
                  )
                  setPage(1)
                }}
                className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="all">Tất cả mức ưu tiên</option>
                <option value="emergency">Cấp cứu</option>
                <option value="normal">Bình thường</option>
              </select>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-4xl text-left text-sm">
              <thead className="bg-subsurface text-xs text-text-muted">
                <tr>
                  {[
                    "STT",
                    "Mã BN / Phiếu",
                    "Họ và tên",
                    "Tuổi & Giới tính",
                    "Lý do khám & Chờ",
                    "Mức ưu tiên",
                    "Thao tác",
                  ].map((heading) => (
                    <th key={heading} className="px-5 py-3.5 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && waitingItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-sm text-text-muted"
                    >
                      Đang tải hàng đợi khám bệnh...
                    </td>
                  </tr>
                ) : paginatedPatients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-sm text-text-muted"
                    >
                      Hiện không có bệnh nhân nào đang chờ khám trong phạm vi
                      lọc.
                    </td>
                  </tr>
                ) : (
                  paginatedPatients.map((item) => {
                    const emergency = isEmergencyQueueItem(item)
                    const isCalling = callingId === item.encounterId
                    return (
                      <tr
                        key={item.encounterId}
                        className="border-t border-border-subtle bg-surface transition-colors hover:bg-canvas"
                      >
                        <td className="px-5 py-5 font-mono font-semibold text-text-secondary">
                          {item.queueNumber}
                        </td>
                        <td className="px-5 py-5">
                          <div className="font-mono font-semibold text-brand-deep">
                            {item.patientId}
                          </div>
                          <div className="font-mono text-xs text-text-muted">
                            {item.encounterId}
                          </div>
                        </td>
                        <td className="px-5 py-5 font-semibold text-text-primary">
                          {item.patientName}
                        </td>
                        <td className="px-5 py-5 text-text-secondary">
                          {item.patientAge} tuổi ·{" "}
                          {formatPatientGender(item.patientGender)}
                        </td>
                        <td className="px-5 py-5">
                          <div className="max-w-xs truncate text-text-primary">
                            {item.chiefComplaint}
                          </div>
                          <div className="text-xs text-text-muted">
                            {formatDepartmentLabel(item.departmentCode)} ·{" "}
                            {formatWaitSince(item.createdAt)}
                          </div>
                        </td>
                        <td className="px-5 py-5">
                          {emergency ? (
                            <span className="inline-flex rounded-full bg-critical-bg px-3 py-1 text-xs font-bold text-critical">
                              Cấp cứu
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-subsurface px-3 py-1 text-xs font-semibold text-text-secondary">
                              Bình thường
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-5">
                          <Button
                            disabled={callingId !== null}
                            onClick={() => void handleCallPatient(item)}
                          >
                            {isCalling ? "Đang gọi..." : "Gọi khám"}
                          </Button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredPatients.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize)
              setPage(1)
            }}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="bệnh nhân"
          />
        </section>
      </main>
    </div>
  )
}
