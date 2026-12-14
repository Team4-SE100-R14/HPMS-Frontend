import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react"
import Button from "@/components/ui/Button"
import { RefreshCw } from "@/components/ui/Icon"
import NamedIcon from "@/components/ui/NamedIcon"
import { useToast } from "@/components/ui/useToast"
import useInpatient from "@/hooks/useInpatient"
import { useWardMonitoring } from "@/hooks/useWardMonitoring"
import { getDetailedErrorMessage } from "@/services/apiError"
import {
  formatMonitoringDateTime,
  formatParameterValue,
  VITAL_PARAMETER_META,
  VITAL_PARAMETER_ORDER,
} from "@/services/monitoringService"
import type { AuthUser } from "@/types/account"
import type { VitalSignsResponse } from "@/types/monitoring"
import {
  addProgressNote,
  allocateBed,
  bedCounts,
  canAllocate,
  canMarkBedReady,
  DEPARTMENTS,
  dischargePatient,
  emptyBeds,
  findBed,
  findRecord,
  markBedReady,
  ROOMS,
  transferBed,
  type Bed,
  type Department,
  type DischargeInput,
  type InpatientRecord,
  type OpResult,
} from "@/utils/inpatient"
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
  canRecordVitals,
  classify,
  levelClasses,
  resolveBedWithVitals,
  type RecordVitalSnapshot,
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
  | { kind: "allocate"; recordId: string; bedCode?: string }
  | { kind: "transfer"; recordId: string }
  | { kind: "discharge"; recordId: string }

function isOpError(result: OpResult): result is { ok: false; error: string } {
  return !result.ok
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
  const rawState = useInpatient()
  const { show, node } = useToast()

  const canMonitor = canRecordVitals(user.role)
  const monitoring = useWardMonitoring({
    enabled: canMonitor,
    soundEnabled,
    onToast: (message, variant) =>
      show(message, variant === "error" ? "error" : "success"),
  })

  const [localTab, setLocalTab] = useState<UnifiedWorkspaceTab>(initialTab)
  const activeTab = controlledTab ?? localTab
  const setActiveTab = (next: UnifiedWorkspaceTab) => {
    setDetailRecordId(null)
    if (onTabChange) onTabChange(next)
    else setLocalTab(next)
  }

  // Shared list filters
  const [department, setDepartment] = useState<Department | "">("")
  const [wardFilter, setWardFilter] = useState("")
  const [room, setRoom] = useState("")
  const [search, setSearch] = useState("")

  // Detail panel state (legacy bed board record drill-down for FE #36 compatibility)
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null)
  const [detailTab, setDetailTab] =
    useState<RecordDetailTab>("Diễn biến bệnh")
  const [lastControlledTab, setLastControlledTab] = useState<
    UnifiedWorkspaceTab | undefined
  >(controlledTab)
  const [lastResetDetailNonce, setLastResetDetailNonce] =
    useState(resetDetailNonce)
  if (
    lastControlledTab !== controlledTab ||
    lastResetDetailNonce !== resetDetailNonce
  ) {
    setLastControlledTab(controlledTab)
    setLastResetDetailNonce(resetDetailNonce)
    setDetailRecordId(null)
  }

  // Dialog state (for Bed Board actions preserved for FE #36)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dialogError, setDialogError] = useState("")

  useEffect(() => {
    onStatusChange?.(monitoring.wardStatus)
  }, [monitoring.wardStatus, onStatusChange])

  // Bridge real monitoring snapshots onto bed records when identifiers align
  const bedSnapshots = useMemo(() => {
    const map: Record<string, RecordVitalSnapshot> = {}
    for (const patient of monitoring.inpatients) {
      const snap = monitoring.snapshotsByInpatient[patient.inpatientId]
      if (!snap) continue
      map[patient.inpatientId] = snap
      for (const rec of rawState.records) {
        if (
          rec.id === patient.inpatientId ||
          rec.patientCode === patient.patientCode ||
          (rec.bedCode && rec.bedCode === patient.bedId)
        ) {
          map[rec.id] = snap
        }
      }
    }
    return map
  }, [monitoring.inpatients, monitoring.snapshotsByInpatient, rawState.records])

  const effectiveState = useMemo(
    () => ({
      records: rawState.records,
      beds: rawState.beds.map((bed) => resolveBedWithVitals(bed, bedSnapshots)),
    }),
    [rawState, bedSnapshots],
  )

  const detailRecord = detailRecordId
    ? findRecord(effectiveState, detailRecordId)
    : undefined
  const dialogRecord = dialog
    ? findRecord(effectiveState, dialog.recordId)
    : undefined

  const counts = bedCounts(effectiveState.beds)
  const roomOptions = ROOMS.filter(
    (item) => !department || item.department === department,
  )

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

  const alertCountByInpatient = useMemo(() => {
    const map = new Map<string, number>()
    for (const alert of monitoring.alerts) {
      map.set(alert.inpatientId, (map.get(alert.inpatientId) ?? 0) + 1)
    }
    return map
  }, [monitoring.alerts])

  const waitingRecords = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("vi")
    return effectiveState.records.filter((record) => {
      if (record.status !== "waiting") return false
      if (department && record.department !== department) return false
      if (!term) return true
      return (
        record.id.toLocaleLowerCase("vi").includes(term) ||
        record.patientName.toLocaleLowerCase("vi").includes(term) ||
        record.patientCode.toLocaleLowerCase("vi").includes(term) ||
        record.diagnosis.toLocaleLowerCase("vi").includes(term)
      )
    })
  }, [effectiveState.records, department, search])

  const openDialog = (next: Dialog | null) => {
    setDialogError("")
    setDialog(next)
  }

  const openDetail = useCallback(
    (record: InpatientRecord, tab: RecordDetailTab = "Diễn biến bệnh") => {
      setDetailRecordId(record.id)
      setDetailTab(tab)
    },
    [],
  )

  const openPatientVitals = useCallback(
    (inpatientId: string) => {
      setDetailRecordId(null)
      setWardFilter("")
      setSearch("")
      monitoring.selectInpatient(inpatientId)
      onRevealWorkspace?.()
      if (onTabChange) onTabChange("vitals")
      else setLocalTab("vitals")
    },
    [monitoring, onRevealWorkspace, onTabChange],
  )

  // Bed board handlers preserved for FE #36
  const handlePickEmptyBed = (bed: Bed) => {
    if (!canAllocate(user.role)) {
      show("Bạn không có quyền xếp giường (403).", "error")
      return
    }
    const candidate = effectiveState.records.find(
      (item) => item.status === "waiting" && item.department === bed.department,
    )
    if (!candidate) {
      show(
        `Không có người bệnh nào đang chờ xếp giường tại ${bed.department}.`,
        "error",
      )
      return
    }
    openDialog({ kind: "allocate", recordId: candidate.id, bedCode: bed.code })
  }

  const handleMarkReady = (bed: Bed) => {
    const result = markBedReady(bed.code, user)
    if (!isOpError(result)) {
      show(`Giường ${bed.code} đã sẵn sàng tiếp nhận người bệnh.`)
    } else {
      show(
        canMarkBedReady(user.role)
          ? result.error
          : "Bạn không có quyền thay đổi trạng thái giường (403).",
        "error",
      )
    }
  }

  const handleAllocate = (bedCode: string) => {
    if (dialog?.kind !== "allocate" || !dialogRecord) return
    const result = allocateBed(dialog.recordId, bedCode, user)
    if (isOpError(result)) {
      setDialogError(result.error)
      return
    }
    setDialog(null)
    show(
      `Đã xếp giường ${bedCode} cho ${dialogRecord.patientName} (${dialogRecord.id}) thành công.`,
    )
  }

  const handleTransfer = (bedCode: string) => {
    if (dialog?.kind !== "transfer" || !dialogRecord) return
    const result = transferBed(dialog.recordId, bedCode, user)
    if (isOpError(result)) {
      setDialogError(result.error)
      return
    }
    setDialog(null)
    show(
      `Đã chuyển ${dialogRecord.patientName} sang giường ${bedCode} thành công.`,
    )
  }

  const handleDischarge = (input: DischargeInput) => {
    if (dialog?.kind !== "discharge" || !dialogRecord) return
    const bedCode = dialogRecord.bedCode
    const dischargedId = dialogRecord.id
    const result = dischargePatient(dischargedId, input, user)
    if (isOpError(result)) {
      setDialogError(result.error)
      return
    }
    setDialog(null)
    show(
      `Đã hoàn tất xuất viện. Bệnh án ${dischargedId} đã khóa và giường ${bedCode ?? ""} chuyển sang Bảo trì.`,
    )
  }

  const handleAddNote = (text: string) => {
    if (!detailRecord) return false
    const result = addProgressNote(detailRecord.id, text, user)
    if (!isOpError(result)) show("Đã lưu diễn biến bệnh và ký số thành công.")
    else show(result.error, "error")
    return result.ok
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
    setActiveTab(TAB_ITEMS[nextIndex].id)
  }

  const matchedDetailInpatient = detailRecord
    ? monitoring.inpatients.find(
        (item) =>
          item.inpatientId === detailRecord.id ||
          item.patientCode === detailRecord.patientCode ||
          (detailRecord.bedCode && item.bedId === detailRecord.bedCode),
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

  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6 lg:p-8">
      {detailRecord ? (
        <InpatientRecordPage
          key={detailRecord.id}
          record={detailRecord}
          bed={findBed(effectiveState, detailRecord.bedCode)}
          role={user.role}
          initialTab={detailTab}
          vitalSnapshot={bedSnapshots[detailRecord.id]}
          vitalRecords={
            matchedDetailInpatient &&
            matchedDetailInpatient.inpatientId === monitoring.selectedInpatientId
              ? monitoring.chartRecords
              : []
          }
          backLabel="← Quay lại Nội trú & giường bệnh"
          onBack={() => setDetailRecordId(null)}
          onTransfer={() =>
            openDialog({ kind: "transfer", recordId: detailRecord.id })
          }
          onDischarge={() =>
            openDialog({ kind: "discharge", recordId: detailRecord.id })
          }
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
                      Bệnh nhân {matchedDetailInpatient.patientFullName} ({matchedDetailInpatient.patientCode}) đang điều trị tại {matchedDetailInpatient.departmentCode}.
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
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-deep">
                Nội trú · Sinh hiệu · Cảnh báo trực tuyến
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                Theo dõi nội trú &amp; sinh hiệu
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Nhập và hủy phiếu sinh hiệu theo thời gian thực, nhận cảnh báo đỏ/vàng qua luồng SSE
              </p>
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
                disabled={monitoring.resyncing || monitoring.inpatientsLoading}
                onClick={() => void monitoring.refreshAll()}
                className="inline-flex items-center gap-1.5 !px-3 !py-1.5 text-xs"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${monitoring.resyncing ? "animate-spin" : ""}`}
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
                        ? waitingRecords.length
                        : counts.total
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
                    const nextDept = event.target.value as Department | ""
                    setDepartment(nextDept)
                    if (
                      room &&
                      nextDept &&
                      !ROOMS.some(
                        (item) =>
                          item.name === room && item.department === nextDept,
                      )
                    ) {
                      setRoom("")
                    }
                  }}
                  className={SELECT}
                >
                  <option value="">Tất cả khoa</option>
                  {DEPARTMENTS.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <select
                  aria-label="Lọc theo phòng"
                  value={room}
                  onChange={(event) => setRoom(event.target.value)}
                  className={SELECT}
                >
                  <option value="">Tất cả phòng / khu</option>
                  {roomOptions.map((item) => (
                    <option key={item.name}>{item.name}</option>
                  ))}
                </select>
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
                {(department || room || search) && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDepartment("")
                      setRoom("")
                      setSearch("")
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
                    Bệnh nhân đang điều trị ({filteredInpatients.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Chọn bệnh nhân để ghi nhận và theo dõi sinh hiệu
                  </p>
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
                    {/* Patient Context & Latest Vitals Summary */}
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
                                Đo lúc {formatMonitoringDateTime(latestVitals.measuredAt)}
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
                lastEventId={monitoring.lastEventId}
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
                state={effectiveState}
                role={user.role}
                department={department}
                onDepartmentChange={setDepartment}
                room={room}
                onRoomChange={setRoom}
                search={search}
                onSearchChange={setSearch}
                hideHeader
                hideFilters
                hideWaitingSidebar
                vitalSnapshots={bedSnapshots}
                onAllocate={(target) =>
                  openDialog({ kind: "allocate", recordId: target.id })
                }
                onPickEmptyBed={handlePickEmptyBed}
                onTransfer={(target) =>
                  openDialog({ kind: "transfer", recordId: target.id })
                }
                onViewRecord={(target) => openDetail(target, "Diễn biến bệnh")}
                onRecordVitals={(target) => {
                  const matched = monitoring.inpatients.find(
                    (item) =>
                      item.inpatientId === target.id ||
                      item.patientCode === target.patientCode ||
                      (target.bedCode && item.bedId === target.bedCode),
                  )
                  if (matched) {
                    openPatientVitals(matched.inpatientId)
                  } else {
                    openDetail(target, "Sinh hiệu")
                  }
                }}
                onMarkReady={handleMarkReady}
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
                    Danh sách chờ xếp giường
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {waitingRecords.length} người bệnh đang chờ tiếp nhận giường nội trú
                  </p>
                </div>
              </div>
              {waitingRecords.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-500">
                  Không có người bệnh nào đang chờ xếp giường phù hợp bộ lọc.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        {[
                          "Mã hồ sơ",
                          "Người bệnh",
                          "Khoa điều trị",
                          "Bác sĩ phụ trách",
                          "Chẩn đoán",
                          "Ngày nhập viện",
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
                      {waitingRecords.map((record) => (
                        <tr key={record.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-bold text-cyan-800">
                            {record.id}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <div className="font-bold text-slate-900">
                              {record.patientName}
                            </div>
                            <div className="font-mono text-xs text-slate-500">
                              {record.patientCode}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                            {record.department}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                            {record.doctor}
                          </td>
                          <td className="max-w-xs truncate px-4 py-3.5 text-slate-700">
                            {record.diagnosis}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">
                            {record.admittedAt}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  openDetail(record, "Thông tin nhập viện")
                                }
                                className="!px-2.5 !py-1.5 text-xs"
                              >
                                Hồ sơ
                              </Button>
                              {canAllocate(user.role) && (
                                <Button
                                  variant="secondary"
                                  onClick={() =>
                                    openDialog({
                                      kind: "allocate",
                                      recordId: record.id,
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
              )}
            </div>
          )}
        </div>
      )}

      {/* Existing Dialogs preserved for FE #36 */}
      {dialog?.kind === "allocate" && dialogRecord && (
        <AllocationDialog
          record={dialogRecord}
          freeBeds={emptyBeds(effectiveState, dialogRecord.department)}
          initialBedCode={dialog.bedCode}
          error={dialogError}
          onClose={() => openDialog(null)}
          onConfirm={handleAllocate}
        />
      )}
      {dialog?.kind === "transfer" && dialogRecord && (
        <TransferDialog
          record={dialogRecord}
          currentBed={findBed(effectiveState, dialogRecord.bedCode)}
          freeBeds={emptyBeds(effectiveState)}
          error={dialogError}
          onClose={() => openDialog(null)}
          onConfirm={handleTransfer}
        />
      )}
      {dialog?.kind === "discharge" && dialogRecord && (
        <DischargeModal
          record={dialogRecord}
          error={dialogError}
          onClose={() => openDialog(null)}
          onConfirm={handleDischarge}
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
