import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import Button from "@/components/ui/Button"
import { ChevronLeft, ChevronRight, RefreshCw } from "@/components/ui/Icon"
import NamedIcon from "@/components/ui/NamedIcon"
import { useToast } from "@/components/ui/useToast"
import { AuthContext } from "@/contexts/authContext"
import { useInpatientCare } from "@/hooks/useInpatientCare"
import { useWardMonitoring } from "@/hooks/useWardMonitoring"
import { getDetailedErrorMessage, getErrorMessage } from "@/services/apiError"
import {
  formatInpatientDateTime,
  formatWaitingDuration,
  inpatientCareService,
} from "@/services/inpatientCareService"
import {
  formatMonitoringDateTime,
  formatParameterValue,
  VITAL_PARAMETER_META,
  VITAL_PARAMETER_ORDER,
} from "@/services/monitoringService"
import type { AuthUser } from "@/types/account"
import type {
  BedCardResponse,
  BedDetailResponse,
  BedFilterStatus,
  DischargeRequest,
  InpatientQueueItemResponse,
  RecordProgressNoteRequest,
  TransferBedRequest,
} from "@/types/inpatient"
import type { VitalSignsResponse } from "@/types/monitoring"
import AllocationDialog from "./AllocationDialog"
import BedBoardPage from "./BedBoardPage"
import DischargeModal from "./DischargeModal"
import InpatientRecordPage, {
  type RecordDetailTab,
} from "./InpatientRecordPage"
import TransferDialog from "./TransferDialog"
import VitalChart from "./VitalChart"
import {
  VitalAlertsPanel,
  VitalBanners,
  VitalEntrySection,
  VitalHistoryCard,
} from "./VitalPanels"
import {
  canAllocateBed,
  canMarkBedReady,
  canRecordVitals,
  classify,
  levelClasses,
  type VitalValues,
  type WardWorkspaceStatus,
} from "./inpatientVitals"

export type UnifiedWorkspaceTab = "vitals" | "alerts" | "beds" | "waiting"

export interface UnifiedInpatientWorkspaceProps {
  user: AuthUser
  initialTab?: UnifiedWorkspaceTab
  activeTab?: UnifiedWorkspaceTab
  onTabChange?: (tab: UnifiedWorkspaceTab) => void
  onRevealWorkspace?: () => void
  resetDetailNonce?: number
  soundEnabled?: boolean
  onStatusChange?: (status: WardWorkspaceStatus) => void
}

type Dialog =
  | {
      kind: "allocate"
      queueItem: InpatientQueueItemResponse
      initialBedId?: string
    }
  | {
      kind: "transfer"
      inpatientId: string
      patientName: string
      patientCode: string | null
      departmentName: string
      currentBedId: string
      currentBedLabel: string
    }
  | {
      kind: "discharge"
      inpatientId: string
      detail: BedDetailResponse
    }

const SELECT =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-cyan-600"

const TAB_ITEMS: { id: UnifiedWorkspaceTab; label: string }[] = [
  { id: "vitals", label: "Theo dõi sinh hiệu" },
  { id: "alerts", label: "Cảnh báo" },
  { id: "beds", label: "Sơ đồ giường" },
  { id: "waiting", label: "Chờ xếp giường" },
]

function latestVitalsToValues(latest: VitalSignsResponse): VitalValues {
  return {
    rr: latest.respiratoryRate,
    spo2: latest.spo2,
    pulse: latest.pulseRate,
    sys: latest.systolicBp,
    dia: latest.diastolicBp,
    temp: latest.temperature,
  }
}

export default function UnifiedInpatientWorkspace({
  user,
  initialTab = "vitals",
  activeTab: controlledTab,
  onTabChange,
  onRevealWorkspace,
  resetDetailNonce = 0,
  soundEnabled = true,
  onStatusChange,
}: UnifiedInpatientWorkspaceProps) {
  const { show, node } = useToast()
  const auth = useContext(AuthContext)
  const claims = auth?.claims ?? null

  const canMonitor = canRecordVitals(user.role)
  const wardScopeKey = useMemo(() => {
    const ids = claims?.khoaPhongIds ?? []
    return [...ids].sort().join(",")
  }, [claims?.khoaPhongIds])

  const [localTab, setLocalTab] = useState<UnifiedWorkspaceTab>(initialTab)
  const activeTab = controlledTab ?? localTab

  // Shared list filters
  const [department, setDepartment] = useState("")
  const [wardFilter, setWardFilter] = useState("")
  const [room, setRoom] = useState("")
  const [bedStatusFilter, setBedStatusFilter] = useState<BedFilterStatus | "">(
    "",
  )
  const [search, setSearch] = useState("")
  const [queuePage, setQueuePage] = useState(0)

  const care = useInpatientCare({
    enabled: canMonitor,
    scopeKey: wardScopeKey,
    department,
    room,
    status: bedStatusFilter,
    queueDepartment: department,
    queuePage,
    onQueuePageClamp: setQueuePage,
  })

  const {
    handleBedUpdated,
    handleVitalsUpdated,
    handleVitalsVoided,
    refreshCareData,
    closeRecord,
  } = care

  const monitoring = useWardMonitoring({
    enabled: canMonitor,
    soundEnabled,
    scopeKey: wardScopeKey,
    onToast: (message, variant) =>
      show(message, variant ?? "success"),
    onBedUpdated: handleBedUpdated,
    onVitalsUpdated: handleVitalsUpdated,
    onVitalsVoided: handleVitalsVoided,
    onResync: () => {
      void refreshCareData()
    },
  })

  const [detailTab, setDetailTab] =
    useState<RecordDetailTab>("Diễn biến bệnh")
  const prevControlledTabRef = useRef<UnifiedWorkspaceTab | undefined>(
    controlledTab,
  )
  const prevResetNonceRef = useRef(resetDetailNonce)

  useEffect(() => {
    const tabChanged = prevControlledTabRef.current !== controlledTab
    const nonceChanged = prevResetNonceRef.current !== resetDetailNonce
    if (!tabChanged && !nonceChanged) return
    prevControlledTabRef.current = controlledTab
    prevResetNonceRef.current = resetDetailNonce
    void Promise.resolve().then(() => {
      closeRecord()
    })
  }, [controlledTab, resetDetailNonce, closeRecord])

  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dialogError, setDialogError] = useState("")
  const [dialogSubmitting, setDialogSubmitting] = useState(false)
  const [markingBedId, setMarkingBedId] = useState<string | null>(null)

  useEffect(() => {
    onStatusChange?.(monitoring.wardStatus)
  }, [monitoring.wardStatus, onStatusChange])

  const setActiveTab = (next: UnifiedWorkspaceTab) => {
    closeRecord()
    if (onTabChange) onTabChange(next)
    else setLocalTab(next)
  }

  const roomOptions = useMemo(() => {
    if (!department) {
      return Array.from(new Set(care.filters.flatMap((dept) => dept.rooms)))
    }
    return (
      care.filters.find((dept) => dept.departmentCode === department)?.rooms ??
      []
    )
  }, [care.filters, department])

  const wardDepartments = useMemo(() => {
    return Array.from(
      new Set(monitoring.inpatients.map((item) => item.departmentCode)),
    ).filter(Boolean)
  }, [monitoring.inpatients])

  const filteredInpatients = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("vi")
    return monitoring.inpatients.filter((patient) => {
      if (wardFilter && patient.departmentCode !== wardFilter) return false
      if (!term) return true
      return (
        patient.patientFullName.toLocaleLowerCase("vi").includes(term) ||
        patient.patientCode.toLocaleLowerCase("vi").includes(term) ||
        (patient.bedId ?? "").toLocaleLowerCase("vi").includes(term) ||
        (patient.roomNumber ?? "").toLocaleLowerCase("vi").includes(term) ||
        patient.departmentCode.toLocaleLowerCase("vi").includes(term)
      )
    })
  }, [monitoring.inpatients, search, wardFilter])

  const filteredQueueItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("vi")
    if (!term) return care.queueItems
    return care.queueItems.filter(
      (item) =>
        item.inpatientId.toLocaleLowerCase("vi").includes(term) ||
        item.patientFullName.toLocaleLowerCase("vi").includes(term) ||
        item.patientId.toLocaleLowerCase("vi").includes(term) ||
        item.admissionDiagnosis.toLocaleLowerCase("vi").includes(term),
    )
  }, [care.queueItems, search])

  const alertCountByInpatient = useMemo(() => {
    const map = new Map<string, number>()
    for (const alert of monitoring.alerts) {
      map.set(alert.inpatientId, (map.get(alert.inpatientId) ?? 0) + 1)
    }
    return map
  }, [monitoring.alerts])

  const openDialog = (next: Dialog | null) => {
    if (dialogSubmitting && next === null) return
    setDialogError("")
    setDialogSubmitting(false)
    setDialog(next)
  }

  const openBedDetailPanel = useCallback(
    (card: BedCardResponse, tab: RecordDetailTab = "Diễn biến bệnh") => {
      setDetailTab(tab)
      if (card.inpatientId) {
        monitoring.selectInpatient(card.inpatientId)
      }
      care.openBedRecord(card)
    },
    [care, monitoring],
  )

  const openQueueDetailPanel = useCallback(
    (
      item: InpatientQueueItemResponse,
      tab: RecordDetailTab = "Thông tin nhập viện",
    ) => {
      setDetailTab(tab)
      care.openQueueRecord(item)
    },
    [care],
  )

  const openPatientVitals = useCallback(
    (inpatientId: string) => {
      closeRecord()
      setWardFilter("")
      setSearch("")
      monitoring.selectInpatient(inpatientId)
      onRevealWorkspace?.()
      if (onTabChange) onTabChange("vitals")
      else setLocalTab("vitals")
    },
    [closeRecord, monitoring, onRevealWorkspace, onTabChange],
  )

  const handlePickEmptyBed = async (bed: BedCardResponse) => {
    if (!canAllocateBed(user.role)) {
      show("Bạn không có quyền xếp giường (403).", "error")
      return
    }

    let targetDepartment = department
    if (!targetDepartment) {
      try {
        const detail = await inpatientCareService.getBedDetail(bed.bedId)
        targetDepartment = detail.departmentCode
      } catch (err) {
        show(
          getErrorMessage(err, "Không thể xác định khoa của giường đã chọn."),
          "error",
        )
        return
      }
    }

    let candidate = care.queueItems.find(
      (item) => item.departmentCode === targetDepartment,
    )
    if (!candidate) {
      try {
        const pageZero = await inpatientCareService.listWaitingQueue({
          department: targetDepartment,
          page: 0,
          size: 1,
        })
        candidate = pageZero.items[0]
      } catch (err) {
        show(
          getErrorMessage(err, "Không thể kiểm tra hàng chờ xếp giường của khoa."),
          "error",
        )
        return
      }
    }
    if (!candidate) {
      show(
        `Không có bệnh nhân nào đang chờ xếp giường tại khoa ${targetDepartment}.`,
        "error",
      )
      return
    }

    openDialog({
      kind: "allocate",
      queueItem: candidate,
      initialBedId: bed.bedId,
    })
  }

  const handleMarkReady = async (bed: BedCardResponse) => {
    if (!canMarkBedReady(user.role)) {
      show("Bạn không có quyền thay đổi trạng thái giường (403).", "error")
      return
    }
    if (markingBedId) return
    setMarkingBedId(bed.bedId)
    try {
      await care.markBedReady(bed.bedId)
      show(`Giường ${bed.bedLabel || bed.bedId} đã sẵn sàng tiếp nhận bệnh nhân.`)
    } catch (err) {
      show(
        getDetailedErrorMessage(err, "Không thể xác nhận giường sẵn sàng."),
        "error",
      )
    } finally {
      setMarkingBedId(null)
    }
  }

  const handleOpenTransferFromCard = async (card: BedCardResponse) => {
    if (!card.inpatientId) return
    try {
      const detail = await inpatientCareService.getBedDetail(card.bedId)
      openDialog({
        kind: "transfer",
        inpatientId: detail.inpatientId ?? card.inpatientId,
        patientName: detail.patientName ?? card.patientName ?? "Bệnh nhân",
        patientCode: detail.patientCode ?? card.patientCode,
        departmentName: detail.departmentName || detail.departmentCode,
        currentBedId: detail.bedId,
        currentBedLabel: detail.bedLabel || detail.bedId,
      })
    } catch (err) {
      show(
        getErrorMessage(err, "Không thể tải thông tin giường hiện tại."),
        "error",
      )
    }
  }

  const handleAllocate = async (bedId: string) => {
    if (dialog?.kind !== "allocate" || dialogSubmitting) return
    setDialogSubmitting(true)
    setDialogError("")
    try {
      await care.allocateBed(dialog.queueItem.inpatientId, bedId)
      await monitoring.refreshAll()
      setDialog(null)
      show(
        `Đã xếp giường ${bedId} cho ${dialog.queueItem.patientFullName} (${dialog.queueItem.inpatientId}) thành công.`,
      )
    } catch (err) {
      setDialogError(getDetailedErrorMessage(err, "Không thể xếp giường."))
    } finally {
      setDialogSubmitting(false)
    }
  }

  const handleTransfer = async (payload: TransferBedRequest) => {
    if (dialog?.kind !== "transfer" || dialogSubmitting) return
    setDialogSubmitting(true)
    setDialogError("")
    try {
      await care.transferBed(dialog.inpatientId, payload)
      await monitoring.refreshAll()
      setDialog(null)
      show(
        `Đã chuyển ${dialog.patientName} sang giường ${payload.targetBedId} thành công.`,
      )
    } catch (err) {
      setDialogError(getDetailedErrorMessage(err, "Không thể chuyển giường."))
    } finally {
      setDialogSubmitting(false)
    }
  }

  const handleDischarge = async (payload: DischargeRequest) => {
    if (dialog?.kind !== "discharge" || dialogSubmitting) {
      return
    }
    if (care.bedOccupantChange) {
      setDialogError(
        "Giường bệnh đã thay đổi bệnh nhân. Không thể hoàn tất xuất viện để tránh ghi nhầm bệnh án.",
      )
      return
    }
    const targetId = dialog.inpatientId
    const targetBed = dialog.detail.bedLabel || dialog.detail.bedId
    setDialogSubmitting(true)
    setDialogError("")
    try {
      await care.dischargeInpatient(targetId, payload)
      await monitoring.refreshAll()
      setDialog(null)
      show(
        `Đã hoàn tất xuất viện cho bệnh án ${targetId}. Giường ${targetBed} chuyển sang Bảo trì.`,
      )
    } catch (err) {
      setDialogError(getDetailedErrorMessage(err, "Không thể hoàn tất xuất viện."))
    } finally {
      setDialogSubmitting(false)
    }
  }

  const handleAddNote = async (
    payload: RecordProgressNoteRequest,
    idempotencyKey: string,
    targetInpatientId?: string,
  ): Promise<boolean> => {
    if (care.bedOccupantChange) {
      show(
        "Giường bệnh đã thay đổi bệnh nhân. Biểu mẫu đã bị khóa để tránh ghi nhầm bệnh án.",
        "error",
      )
      return false
    }
    const pinnedInpatientId =
      targetInpatientId ??
      (care.selectedTarget?.kind === "bed"
        ? care.selectedTarget.inpatientId
        : care.selectedTarget?.item.inpatientId) ??
      care.bedDetail?.inpatientId
    if (
      !pinnedInpatientId ||
      (care.bedDetail?.inpatientId &&
        care.bedDetail.inpatientId !== pinnedInpatientId)
    ) {
      show(
        "Mã bệnh án không khớp với giường đang xem. Vui lòng tải lại trước khi lưu diễn biến.",
        "error",
      )
      return false
    }
    try {
      await care.recordProgressNote(pinnedInpatientId, payload, idempotencyKey)
      show("Đã ghi nhận diễn biến điều trị thành công.")
      return true
    } catch (err) {
      show(
        getDetailedErrorMessage(err, "Không thể lưu diễn biến điều trị."),
        "error",
      )
      return false
    }
  }

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
    event.preventDefault()
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % TAB_ITEMS.length
        : (index - 1 + TAB_ITEMS.length) % TAB_ITEMS.length
    const nextTabId = TAB_ITEMS[nextIndex].id
    setActiveTab(nextTabId)
    if (typeof document !== "undefined") {
      document.getElementById(`unified-tab-${nextTabId}`)?.focus()
    }
  }

  const activeDetailInpatientId = care.bedDetail?.inpatientId ?? null
  const matchedDetailInpatient = activeDetailInpatientId
    ? monitoring.inpatients.find(
        (item) => item.inpatientId === activeDetailInpatientId,
      )
    : undefined

  const activeInpatient = monitoring.selectedInpatient
  const activeContextForSelected =
    activeInpatient &&
    monitoring.context?.inpatientId === activeInpatient.inpatientId
      ? monitoring.context
      : null
  const latestVitals = activeContextForSelected?.latestVitals ?? null
  const activeChartRecords = activeInpatient
    ? monitoring.chartRecords.filter(
        (item) => item.inpatientId === activeInpatient.inpatientId,
      )
    : []
  const activeHistoryItems = activeInpatient
    ? monitoring.historyItems.filter(
        (item) => item.inpatientId === activeInpatient.inpatientId,
      )
    : []

  const waitingBadgeCount = care.queueMeta?.totalElements ?? care.queueItems.length

  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6 lg:p-8">
      {care.selectedTarget ? (
        <InpatientRecordPage
          key={
            care.selectedTarget.kind === "bed"
              ? `bed-${care.selectedTarget.bedId}-${care.selectedTarget.inpatientId ?? "empty"}`
              : `queue-${care.selectedTarget.item.inpatientId}`
          }
          detail={care.bedDetail}
          detailLoading={care.bedDetailLoading}
          detailError={care.bedDetailError}
          occupantChange={care.bedOccupantChange}
          onRetryDetail={() => {
            if (care.selectedTarget?.kind === "bed") {
              void care.loadBedDetail(care.selectedTarget.bedId)
            }
          }}
          isWaitingForBed={care.selectedTarget.kind === "queue"}
          progressNotes={care.progressNotes}
          notesMeta={care.notesMeta}
          notesLoading={care.notesLoading}
          notesError={care.notesError}
          onNotesPageChange={care.changeNotesPage}
          onRetryNotes={() => {
            if (activeDetailInpatientId) {
              void care.loadProgressNotes(activeDetailInpatientId, care.notesPage)
            }
          }}
          role={user.role}
          initialTab={detailTab}
          vitalSnapshot={
            activeDetailInpatientId
              ? monitoring.snapshotsByInpatient[activeDetailInpatientId]
              : undefined
          }
          vitalRecords={
            matchedDetailInpatient &&
            matchedDetailInpatient.inpatientId === monitoring.selectedInpatientId
              ? monitoring.chartRecords
              : []
          }
          backLabel="← Quay lại Điều trị & giường bệnh"
          onBack={closeRecord}
          onAllocate={
            care.selectedTarget.kind === "queue"
              ? () => {
                  if (care.selectedTarget?.kind !== "queue") return
                  openDialog({
                    kind: "allocate",
                    queueItem: care.selectedTarget.item,
                  })
                }
              : undefined
          }
          onTransfer={() => {
            if (!care.bedDetail?.inpatientId || !care.bedDetail.bedId) return
            openDialog({
              kind: "transfer",
              inpatientId: care.bedDetail.inpatientId,
              patientName: care.bedDetail.patientName ?? "Bệnh nhân",
              patientCode: care.bedDetail.patientCode,
              departmentName:
                care.bedDetail.departmentName || care.bedDetail.departmentCode,
              currentBedId: care.bedDetail.bedId,
              currentBedLabel: care.bedDetail.bedLabel || care.bedDetail.bedId,
            })
          }}
          onDischarge={() => {
            if (care.bedOccupantChange || !care.bedDetail?.inpatientId) return
            openDialog({
              kind: "discharge",
              inpatientId: care.bedDetail.inpatientId,
              detail: care.bedDetail,
            })
          }}
          onAddNote={handleAddNote}
          vitalSection={
            matchedDetailInpatient ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-200 bg-cyan-50 p-4">
                  <div>
                    <p className="text-sm font-bold text-cyan-950">
                      Theo dõi sinh hiệu trực tuyến trên máy chủ
                    </p>
                    <p className="text-xs text-cyan-800">
                      Bệnh nhân {matchedDetailInpatient.patientFullName} (
                      {matchedDetailInpatient.patientCode}) đang điều trị tại{" "}
                      {matchedDetailInpatient.departmentCode}.
                    </p>
                  </div>
                  <Button
                    onClick={() =>
                      openPatientVitals(matchedDetailInpatient.inpatientId)
                    }
                  >
                    Mở bảng nhập &amp; lịch sử sinh hiệu
                  </Button>
                </div>
                <VitalChart
                  records={
                    matchedDetailInpatient.inpatientId ===
                    monitoring.selectedInpatientId
                      ? activeChartRecords
                      : []
                  }
                  loading={
                    matchedDetailInpatient.inpatientId ===
                    monitoring.selectedInpatientId
                      ? monitoring.historyLoading
                      : false
                  }
                  error={
                    matchedDetailInpatient.inpatientId ===
                    monitoring.selectedInpatientId
                      ? monitoring.historyError
                      : null
                  }
                  onRetry={() => void monitoring.refreshAll()}
                />
              </div>
            ) : (
              <VitalChart records={[]} />
            )
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Header & Live Monitoring Summary */}
          <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
                Nội trú &amp; sinh hiệu
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-800">
                Đang điều trị:{" "}
                <span className="text-sm">{monitoring.inpatients.length}</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("alerts")}
                className="cursor-pointer rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
              >
                Cảnh báo chưa xác nhận:{" "}
                <span className="text-sm">{monitoring.alerts.length}</span>
              </button>
              <Button
                variant="secondary"
                disabled={monitoring.resyncing || care.bedsLoading}
                onClick={() => {
                  void monitoring.refreshAll()
                  void care.refreshCareData()
                }}
                className="inline-flex items-center gap-1.5 !px-3 !py-1.5 text-xs"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${
                    monitoring.resyncing || care.bedsLoading ? "animate-spin" : ""
                  }`}
                />
                Làm mới
              </Button>
            </div>
          </div>

          {/* Unified Tabs & Filters */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div
              className="flex overflow-x-auto border-b border-slate-200 px-4"
              role="tablist"
              aria-label="Phân khu Nội trú và theo dõi sinh hiệu"
            >
              {TAB_ITEMS.map((tab, index) => {
                const selected = activeTab === tab.id
                const badge =
                  tab.id === "vitals"
                    ? monitoring.inpatients.length
                    : tab.id === "alerts"
                      ? monitoring.alerts.length
                      : tab.id === "waiting"
                        ? waitingBadgeCount
                        : care.beds.length
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`unified-tab-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={`unified-panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={`flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-3.5 text-sm font-bold transition-colors ${
                      selected
                        ? "border-cyan-700 text-cyan-800"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        tab.id === "alerts" && monitoring.alerts.length > 0
                          ? "bg-red-600 text-white"
                          : selected
                            ? "bg-cyan-50 text-cyan-800"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {badge}
                    </span>
                  </button>
                )
              })}
            </div>

            {activeTab === "vitals" ? (
              <div className="flex flex-col gap-3 p-3 md:flex-row">
                <select
                  aria-label="Lọc theo khoa điều trị"
                  value={wardFilter}
                  onChange={(event) => setWardFilter(event.target.value)}
                  className={SELECT}
                >
                  <option value="">Tất cả khoa phụ trách</option>
                  {wardDepartments.map((deptCode) => (
                    <option key={deptCode} value={deptCode}>
                      {deptCode}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1 md:max-w-md">
                  <NamedIcon
                    name="search"
                    className="absolute left-3 top-2.5 size-5 text-slate-400"
                  />
                  <input
                    aria-label="Tìm bệnh nhân nội trú"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tìm tên bệnh nhân, mã BN, phòng hoặc mã giường..."
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:ring-3 focus:ring-cyan-100"
                  />
                </div>
                {(wardFilter || search) && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setWardFilter("")
                      setSearch("")
                    }}
                    className="text-xs text-slate-600"
                  >
                    Xóa bộ lọc
                  </Button>
                )}
              </div>
            ) : activeTab !== "alerts" ? (
              <div className="flex flex-col gap-3 p-3 md:flex-row">
                <select
                  aria-label="Lọc theo khoa"
                  value={department}
                  onChange={(event) => {
                    const nextDept = event.target.value
                    setDepartment(nextDept)
                    setQueuePage(0)
                    const nextRooms =
                      care.filters.find((d) => d.departmentCode === nextDept)
                        ?.rooms ?? []
                    if (room && nextDept && !nextRooms.includes(room)) {
                      setRoom("")
                    }
                  }}
                  className={SELECT}
                >
                  <option value="">Tất cả khoa phụ trách</option>
                  {care.filters.map((item) => (
                    <option key={item.departmentCode} value={item.departmentCode}>
                      {item.departmentName}
                    </option>
                  ))}
                </select>

                {activeTab === "beds" && (
                  <>
                    <select
                      aria-label="Lọc theo phòng"
                      value={room}
                      onChange={(event) => setRoom(event.target.value)}
                      className={SELECT}
                    >
                      <option value="">Tất cả phòng / khu</option>
                      {roomOptions.map((item) => (
                        <option key={item} value={item}>
                          Phòng {item}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Lọc theo trạng thái giường"
                      value={bedStatusFilter}
                      onChange={(event) =>
                        setBedStatusFilter(
                          event.target.value as BedFilterStatus | "",
                        )
                      }
                      className={SELECT}
                    >
                      <option value="">Tất cả trạng thái</option>
                      <option value="AVAILABLE">Giường trống</option>
                      <option value="OCCUPIED">Đang sử dụng</option>
                      <option value="MAINTENANCE">Bảo trì / Khử khuẩn</option>
                    </select>
                  </>
                )}

                <div className="relative flex-1 md:max-w-md">
                  <NamedIcon
                    name="search"
                    className="absolute left-3 top-2.5 size-5 text-slate-400"
                  />
                  <input
                    aria-label="Tìm theo tên bệnh nhân, mã bệnh nhân hoặc mã giường"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tìm theo mã giường, tên hoặc mã bệnh nhân..."
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:ring-3 focus:ring-cyan-100"
                  />
                </div>
                {(department || room || bedStatusFilter || search) && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDepartment("")
                      setRoom("")
                      setBedStatusFilter("")
                      setSearch("")
                      setQueuePage(0)
                    }}
                    className="text-xs text-slate-600"
                  >
                    Xóa bộ lọc
                  </Button>
                )}
              </div>
            ) : null}
          </div>

          {/* Tab Panels */}
          {activeTab === "vitals" && (
            <div
              role="tabpanel"
              id="unified-panel-vitals"
              aria-labelledby="unified-tab-vitals"
              className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]"
            >
              {/* Left Sidebar: Admitted Patients */}
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-4 py-3.5">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Đang điều trị ({filteredInpatients.length})
                  </h2>
                </div>

                {monitoring.inpatientsError ? (
                  <div className="space-y-3 p-5 text-center">
                    <p className="text-sm text-red-700">
                      {monitoring.inpatientsError}
                    </p>
                    <Button
                      variant="secondary"
                      onClick={() => void monitoring.refreshAll()}
                    >
                      Thử tải lại
                    </Button>
                  </div>
                ) : monitoring.inpatientsLoading ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    Đang tải danh sách bệnh nhân nội trú...
                  </div>
                ) : filteredInpatients.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    Không có bệnh nhân nội trú nào phù hợp trong phạm vi khoa phụ trách.
                  </div>
                ) : (
                  <ul className="max-h-[42rem] divide-y divide-slate-200 overflow-y-auto">
                    {filteredInpatients.map((patient) => {
                      const selected =
                        patient.inpatientId === monitoring.selectedInpatientId
                      const snapshot =
                        monitoring.snapshotsByInpatient[patient.inpatientId]
                      const patientAlerts =
                        alertCountByInpatient.get(patient.inpatientId) ?? 0

                      return (
                        <li key={patient.inpatientId}>
                          <button
                            type="button"
                            onClick={() =>
                              monitoring.selectInpatient(patient.inpatientId)
                            }
                            aria-current={selected ? "true" : undefined}
                            className={`w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                              selected
                                ? "bg-cyan-50/90 ring-1 ring-inset ring-cyan-200"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-heading text-sm font-bold text-slate-900">
                                  {patient.patientFullName}
                                </p>
                                <p className="mt-0.5 font-mono text-xs font-semibold text-cyan-800">
                                  {patient.patientCode}
                                </p>
                              </div>
                              {patientAlerts > 0 && (
                                <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                                  {patientAlerts} CB
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                              <span>
                                {[
                                  patient.departmentCode,
                                  patient.roomNumber
                                    ? `P.${patient.roomNumber}`
                                    : null,
                                  patient.bedId,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                              {snapshot && (
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                    snapshot.status === "red"
                                      ? levelClasses.red
                                      : snapshot.status === "yellow"
                                        ? levelClasses.yellow
                                        : snapshot.status === "incomplete"
                                          ? levelClasses.missing
                                          : levelClasses.normal
                                  }`}
                                >
                                  {snapshot.status === "red"
                                    ? "Đỏ"
                                    : snapshot.status === "yellow"
                                      ? "Vàng"
                                      : snapshot.status === "incomplete"
                                        ? "Thiếu"
                                        : "Ổn định"}
                                </span>
                              )}
                            </div>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              {/* Right Workspace: Selected Inpatient Vitals */}
              <div className="space-y-5">
                {!activeInpatient ? (
                  monitoring.selectedInpatientId &&
                  (monitoring.inpatientsLoading || monitoring.contextLoading) ? (
                    <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                      Đang tải hồ sơ sinh hiệu của bệnh nhân...
                    </section>
                  ) : (
                    <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                      Hãy chọn một bệnh nhân đang điều trị ở danh sách bên trái để xem bối cảnh ngưỡng sinh lý, biểu đồ xu hướng và nhập phiếu sinh hiệu.
                    </section>
                  )
                ) : (
                  <>
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-xl font-bold text-slate-900">
                              {activeInpatient.patientFullName}
                            </h2>
                            <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 font-mono text-xs font-bold text-cyan-800">
                              {activeInpatient.patientCode}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {activeInpatient.departmentCode} · Phòng{" "}
                            {activeInpatient.roomNumber ?? "Chưa xếp"} · Giường{" "}
                            {activeInpatient.bedId ?? "Chưa xếp"} · Nhập viện:{" "}
                            {formatMonitoringDateTime(activeInpatient.admittedAt)}
                          </p>
                        </div>

                        {!monitoring.contextLoading &&
                          !monitoring.contextError &&
                          latestVitals && (
                            <div className="text-left sm:text-right">
                              <span className="text-xs font-semibold text-slate-500">
                                Phiếu hợp lệ gần nhất:{" "}
                                <strong className="font-mono text-cyan-800">
                                  {latestVitals.vitalsCode}
                                </strong>
                              </span>
                              <p className="text-xs text-slate-500">
                                Đo lúc{" "}
                                {formatMonitoringDateTime(latestVitals.measuredAt)}
                              </p>
                            </div>
                          )}
                      </div>

                      {monitoring.contextError ? (
                        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                          {monitoring.contextError}
                        </div>
                      ) : monitoring.contextLoading && !activeContextForSelected ? (
                        <div className="mt-4 text-xs text-slate-500">
                          Đang tải chỉ số gần nhất và giới hạn sinh lý...
                        </div>
                      ) : latestVitals ? (
                        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                          {(() => {
                            const values = latestVitalsToValues(latestVitals)
                            const mapKey: Record<
                              (typeof VITAL_PARAMETER_ORDER)[number],
                              keyof VitalValues
                            > = {
                              RESPIRATORY_RATE: "rr",
                              SPO2: "spo2",
                              PULSE_RATE: "pulse",
                              SYSTOLIC_BP: "sys",
                              DIASTOLIC_BP: "dia",
                              TEMPERATURE: "temp",
                            }
                            return VITAL_PARAMETER_ORDER.map((parameter) => {
                              const key = mapKey[parameter]
                              const val = values[key]
                              const level = classify(key, val)
                              const meta = VITAL_PARAMETER_META[parameter]
                              return (
                                <div
                                  key={parameter}
                                  className={`rounded-lg border px-3 py-2 ${levelClasses[level]}`}
                                >
                                  <div className="text-[11px] font-medium opacity-80">
                                    {meta.label}
                                  </div>
                                  <div className="mt-0.5 font-mono text-sm font-bold">
                                    {val === null
                                      ? "Thiếu"
                                      : formatParameterValue(parameter, val)}
                                  </div>
                                </div>
                              )
                            })
                          })()}
                        </div>
                      ) : (
                        <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                          Bệnh nhân chưa có phiếu sinh hiệu hợp lệ nào.
                        </p>
                      )}
                    </section>

                    <VitalEntrySection
                      patient={activeInpatient}
                      context={activeContextForSelected}
                      canRecord={canMonitor}
                      submitting={monitoring.submittingVitals}
                      suppressedParameters={
                        monitoring.suppressedNotice?.inpatientId ===
                        activeInpatient.inpatientId
                          ? monitoring.suppressedNotice.parameters
                          : undefined
                      }
                      onSubmit={monitoring.submitVitals}
                      onSuccess={(saved) =>
                        show(
                          `Đã lưu phiếu sinh hiệu ${saved.vitalsCode} cho ${activeInpatient.patientFullName}.`,
                        )
                      }
                    />

                    <VitalChart
                      records={activeChartRecords}
                      loading={monitoring.historyLoading}
                      error={monitoring.historyError}
                      onRetry={() => void monitoring.refreshAll()}
                    />

                    <VitalHistoryCard
                      items={activeHistoryItems}
                      meta={monitoring.historyMeta}
                      loading={monitoring.historyLoading}
                      error={monitoring.historyError}
                      includeVoided={monitoring.includeVoided}
                      canVoid={canMonitor}
                      onToggleIncludeVoided={monitoring.setIncludeVoided}
                      onPageChange={monitoring.setHistoryPage}
                      onVoid={async (vitalsId, reason) => {
                        await monitoring.submitVoidVitals(vitalsId, reason)
                        show("Đã hủy phiếu sinh hiệu và cập nhật trạng thái khoa.")
                      }}
                      onRetry={() => void monitoring.refreshAll()}
                    />
                  </>
                )}
              </div>
            </div>
          )}

          {activeTab === "alerts" && (
            <div
              role="tabpanel"
              id="unified-panel-alerts"
              aria-labelledby="unified-tab-alerts"
            >
              <VitalAlertsPanel
                alerts={monitoring.alerts}
                loading={monitoring.alertsLoading}
                error={monitoring.alertsError}
                sseState={monitoring.sseState}
                resyncing={monitoring.resyncing}
                acknowledgingId={monitoring.acknowledgingId}
                onAcknowledge={async (alertId) => {
                  await monitoring.submitAcknowledgeAlert(alertId)
                  show("Đã xác nhận tiếp nhận cảnh báo y tế.")
                }}
                onOpenPatient={openPatientVitals}
                onRefresh={() => void monitoring.refreshAll()}
              />
            </div>
          )}

          {activeTab === "beds" && (
            <div
              role="tabpanel"
              id="unified-panel-beds"
              aria-labelledby="unified-tab-beds"
            >
              <BedBoardPage
                beds={care.beds}
                bedsLoading={care.bedsLoading}
                bedsError={care.bedsError}
                onRetryBeds={() => void care.loadBeds()}
                filters={care.filters}
                queueItems={care.queueItems}
                queueMeta={care.queueMeta}
                queueLoading={care.queueLoading}
                queueError={care.queueError}
                onRetryQueue={() => void care.loadQueue()}
                onQueuePageChange={setQueuePage}
                role={user.role}
                department={department}
                onDepartmentChange={setDepartment}
                room={room}
                onRoomChange={setRoom}
                status={bedStatusFilter}
                onStatusChange={setBedStatusFilter}
                search={search}
                onSearchChange={setSearch}
                hideHeader
                hideFilters
                hideWaitingSidebar
                vitalSnapshots={monitoring.snapshotsByInpatient}
                flashingBedId={care.flashingBedId}
                markingBedId={markingBedId}
                onAllocate={(target) =>
                  openDialog({ kind: "allocate", queueItem: target })
                }
                onPickEmptyBed={(bed) => void handlePickEmptyBed(bed)}
                onTransfer={(card) => void handleOpenTransferFromCard(card)}
                onViewRecord={(card) =>
                  openBedDetailPanel(card, "Diễn biến bệnh")
                }
                onRecordVitals={(card) => {
                  if (card.inpatientId) {
                    openPatientVitals(card.inpatientId)
                  }
                }}
                onMarkReady={(bed) => void handleMarkReady(bed)}
              />
            </div>
          )}

          {activeTab === "waiting" && (
            <div
              role="tabpanel"
              id="unified-panel-waiting"
              aria-labelledby="unified-tab-waiting"
              className="rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="font-extrabold text-slate-900">
                    Chờ xếp giường
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {waitingBadgeCount} bệnh nhân đang chờ
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={care.queueLoading}
                  onClick={() => void care.loadQueue()}
                >
                  Làm mới hàng chờ
                </Button>
              </div>

              {care.queueError && (
                <div
                  role="alert"
                  className="m-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span>{care.queueError}</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void care.loadQueue()}
                  >
                    Thử lại
                  </Button>
                </div>
              )}

              {care.queueLoading && filteredQueueItems.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Đang tải hàng chờ xếp giường...
                </div>
              ) : filteredQueueItems.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-500">
                  Không có bệnh nhân nào đang chờ xếp giường phù hợp bộ lọc.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          {[
                            "Mã hồ sơ",
                            "Bệnh nhân",
                            "Khoa điều trị",
                            "Bác sĩ phụ trách",
                            "Chẩn đoán",
                            "Chỉ định / Chờ",
                            "Thao tác",
                          ].map((heading) => (
                            <th
                              key={heading}
                              className="whitespace-nowrap px-4 py-3 font-semibold"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredQueueItems.map((record) => (
                          <tr
                            key={record.inpatientId}
                            className="hover:bg-slate-50/70"
                          >
                            <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-bold text-cyan-800">
                              {record.inpatientId}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <div className="font-bold text-slate-900">
                                {record.patientFullName}
                              </div>
                              <div className="font-mono text-xs text-slate-500">
                                {record.patientId}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                              {record.departmentName}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                              {record.attendingDoctor?.fullName ?? "—"}
                            </td>
                            <td className="max-w-xs truncate px-4 py-3.5 text-slate-700">
                              {record.icd10Code
                                ? `${record.icd10Code} · `
                                : ""}
                              {record.admissionDiagnosis}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                              <div>
                                {formatInpatientDateTime(record.indicatedAt)}
                              </div>
                              <div className="font-semibold text-amber-700">
                                Chờ {formatWaitingDuration(record.waitingMinutes)}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="ghost"
                                  onClick={() =>
                                    openQueueDetailPanel(
                                      record,
                                      "Thông tin nhập viện",
                                    )
                                  }
                                  className="!px-2.5 !py-1.5 text-xs"
                                >
                                  Hồ sơ
                                </Button>
                                {canAllocateBed(user.role) && (
                                  <Button
                                    variant="secondary"
                                    onClick={() =>
                                      openDialog({
                                        kind: "allocate",
                                        queueItem: record,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 !px-3 !py-1.5 text-xs"
                                  >
                                    <NamedIcon name="bed" className="size-3.5" />
                                    Xếp giường
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {care.queueMeta && care.queueMeta.totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
                      <span>
                        Trang {care.queueMeta.page + 1} /{" "}
                        {Math.max(1, care.queueMeta.totalPages)}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={
                            !care.queueMeta.hasPrevious || care.queueLoading
                          }
                          onClick={() =>
                            setQueuePage((p) => Math.max(0, p - 1))
                          }
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Trước
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!care.queueMeta.hasNext || care.queueLoading}
                          onClick={() => setQueuePage((p) => p + 1)}
                        >
                          Sau
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {dialog?.kind === "allocate" && (
        <AllocationDialog
          queueItem={dialog.queueItem}
          initialBedId={dialog.initialBedId}
          error={dialogError}
          submitting={dialogSubmitting}
          onClose={() => openDialog(null)}
          onConfirm={(bedId) => void handleAllocate(bedId)}
        />
      )}
      {dialog?.kind === "transfer" && (
        <TransferDialog
          inpatientId={dialog.inpatientId}
          patientName={dialog.patientName}
          patientCode={dialog.patientCode}
          departmentName={dialog.departmentName}
          currentBedId={dialog.currentBedId}
          currentBedLabel={dialog.currentBedLabel}
          error={dialogError}
          submitting={dialogSubmitting}
          onClose={() => openDialog(null)}
          onConfirm={(payload) => void handleTransfer(payload)}
        />
      )}
      {dialog?.kind === "discharge" && (
        <DischargeModal
          key={dialog.inpatientId}
          detail={dialog.detail}
          occupantChange={care.bedOccupantChange}
          error={dialogError}
          submitting={dialogSubmitting}
          onClose={() => openDialog(null)}
          onConfirm={(payload) => void handleDischarge(payload)}
        />
      )}

      <VitalBanners
        banners={monitoring.visibleBanners}
        acknowledgingId={monitoring.acknowledgingId}
        onOpenPatient={openPatientVitals}
        onAcknowledge={async (alertId) => {
          try {
            await monitoring.submitAcknowledgeAlert(alertId)
            show("Đã xác nhận tiếp nhận cảnh báo y tế.")
          } catch (err) {
            show(
              getDetailedErrorMessage(err, "Không thể xác nhận cảnh báo y tế."),
              "error",
            )
          }
        }}
        onDismiss={monitoring.dismissBanner}
      />

      {node}
    </main>
  )
}
