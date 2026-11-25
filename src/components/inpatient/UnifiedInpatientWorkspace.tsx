import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { AuthUser } from "@/types/account"
import useInpatient from "@/hooks/useInpatient"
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
  resetInpatientState,
  ROOMS,
  transferBed,
  type Bed,
  type Department,
  type DischargeInput,
  type InpatientRecord,
  type OpResult,
} from "@/utils/inpatient"
import Button from "@/components/ui/Button"
import NamedIcon from "@/components/ui/NamedIcon"
import { useToast } from "@/components/ui/useToast"
import AllocationDialog from "./AllocationDialog"
import BedBoardPage from "./BedBoardPage"
import DischargeModal from "./DischargeModal"
import InpatientRecordPage, {
  type RecordDetailTab,
} from "./InpatientRecordPage"
import TransferDialog from "./TransferDialog"
import {
  VitalAlertsPanel,
  VitalBanners,
  VitalDemoPanel,
  VitalEntrySection,
} from "./VitalPanels"
import {
  assessment,
  canRecordVitals,
  formatValue,
  getCurrentTimestamp,
  initialVitalAlerts,
  initialVitalHistories,
  initialVitalSnapshots,
  METRICS,
  nowInput,
  resolveActiveAlerts,
  resolveBedWithVitals,
  statusFrom,
  type Connection,
  type Evaluation,
  type Level,
  type MetricKey,
  type RecordVitalSnapshot,
  type VitalAlertItem,
  type VitalBanner,
  type VitalRecord,
  type VitalValues,
  type WardWorkspaceStatus,
} from "./inpatientVitals"

export type UnifiedWorkspaceTab = "beds" | "waiting" | "alerts"

export interface UnifiedInpatientWorkspaceProps {
  user: AuthUser
  initialTab?: UnifiedWorkspaceTab
  activeTab?: UnifiedWorkspaceTab
  onTabChange?: (tab: UnifiedWorkspaceTab) => void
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

const EMPTY_FORM: Record<MetricKey, string> = {
  rr: "",
  spo2: "",
  pulse: "",
  sys: "",
  dia: "",
  temp: "",
}

const SELECT =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-cyan-600"

const TAB_ITEMS: { id: UnifiedWorkspaceTab; label: string }[] = [
  { id: "beds", label: "Giường" },
  { id: "waiting", label: "Chờ xếp giường" },
  { id: "alerts", label: "Cảnh báo" },
]

export default function UnifiedInpatientWorkspace({
  user,
  initialTab = "beds",
  activeTab: controlledTab,
  onTabChange,
  resetDetailNonce = 0,
  soundEnabled = true,
  onStatusChange,
}: UnifiedInpatientWorkspaceProps) {
  const rawState = useInpatient()
  const { show, node } = useToast()

  const [localTab, setLocalTab] = useState<UnifiedWorkspaceTab>(initialTab)
  const activeTab = controlledTab ?? localTab
  const setActiveTab = (next: UnifiedWorkspaceTab) => {
    setDetailRecordId(null)
    if (onTabChange) onTabChange(next)
    else setLocalTab(next)
  }

  // Shared list filters
  const [department, setDepartment] = useState<Department | "">("")
  const [room, setRoom] = useState("")
  const [search, setSearch] = useState("")

  // Detail panel state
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

  // Dialog state
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dialogError, setDialogError] = useState("")

  // Vitals & alerts state keyed by recordId (single source of truth linked to InpatientState)
  const [snapshots, setSnapshots] = useState<
    Record<string, RecordVitalSnapshot>
  >(initialVitalSnapshots)
  const [histories, setHistories] = useState<Record<string, VitalRecord[]>>(
    initialVitalHistories,
  )
  const [rawAlerts, setRawAlerts] = useState<VitalAlertItem[]>(() =>
    initialVitalAlerts(rawState),
  )
  const [banners, setBanners] = useState<VitalBanner[]>([])
  const [alertFilter, setAlertFilter] = useState<
    "all" | "unread" | "red" | "yellow"
  >("all")
  const [flashingBedCode, setFlashingBedCode] = useState<string | null>(null)

  // Vital entry form state
  const [form, setForm] = useState<Record<MetricKey, string>>(EMPTY_FORM)
  const [measuredAt, setMeasuredAt] = useState(() => nowInput(0))
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const [vitalNote, setVitalNote] = useState("")
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [metric, setMetric] = useState<MetricKey>("spo2")
  const [thresholdOpen, setThresholdOpen] = useState(false)

  // Demo & SSE simulation controls
  const [demoOpen, setDemoOpen] = useState(false)
  const [simulatedMinutes, setSimulatedMinutes] = useState(0)
  const [connection, setConnection] = useState<Connection>("connected")
  const [retry, setRetry] = useState(1)
  const [bellShake, setBellShake] = useState(false)
  const [scenarioStep, setScenarioStep] = useState<Record<string, number>>({})
  const triggerLog = useRef<
    { patientId: string; key: MetricKey; level: Level; minute: number }[]
  >([])
  const patientState = useRef<Record<string, "normal" | "yellow" | "red">>({})
  const alertSequence = useRef(1025)
  const recordSequence = useRef(143)

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  // Merge InpatientState beds with live vital snapshots
  const effectiveState = useMemo(
    () => ({
      records: rawState.records,
      beds: rawState.beds.map((bed) => resolveBedWithVitals(bed, snapshots)),
    }),
    [rawState, snapshots],
  )

  // Resolve alerts dynamically against InpatientState (ignores discharged, tracks bed transfers)
  const activeAlerts = useMemo(
    () => resolveActiveAlerts(rawAlerts, rawState),
    [rawAlerts, rawState],
  )

  const unreadCount = useMemo(
    () => activeAlerts.filter((item) => !item.acknowledged).length,
    [activeAlerts],
  )

  const connectionLabel =
    connection === "connected"
      ? "Đang kết nối trực tiếp"
      : connection === "lost"
        ? `Mất kết nối - thử lại sau ${retry} giây`
        : connection === "refreshing"
          ? "Đang làm mới phiên..."
          : "Đã kết nối lại"

  useEffect(() => {
    onStatusChange?.({
      connectionLabel,
      connectionProblem:
        connection === "lost" || connection === "refreshing",
      unread: unreadCount,
      bellShake,
    })
  }, [bellShake, connection, connectionLabel, onStatusChange, unreadCount])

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

  const filteredAlerts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("vi")
    return activeAlerts.filter((item) => {
      const record = findRecord(effectiveState, item.recordId)
      if (department && record?.department !== department) return false
      if (room) {
        const bed = findBed(effectiveState, item.bedCode)
        if (bed?.room !== room) return false
      }
      if (
        alertFilter !== "all" &&
        !(alertFilter === "unread" && !item.acknowledged) &&
        item.level !== alertFilter
      ) {
        return false
      }
      if (!term) return true
      return (
        item.bedCode.toLocaleLowerCase("vi").includes(term) ||
        item.patientName.toLocaleLowerCase("vi").includes(term) ||
        item.patientId.toLocaleLowerCase("vi").includes(term) ||
        item.recordId.toLocaleLowerCase("vi").includes(term)
      )
    })
  }, [activeAlerts, alertFilter, department, effectiveState, room, search])

  const openDialog = (next: Dialog | null) => {
    setDialogError("")
    setDialog(next)
  }

  const openDetail = useCallback(
    (record: InpatientRecord, tab: RecordDetailTab = "Diễn biến bệnh") => {
      setDetailRecordId(record.id)
      setDetailTab(tab)
      setEvaluation(null)
      setForm(EMPTY_FORM)
      setVitalNote("")
      setTouched({})
      setMeasuredAt(nowInput(simulatedMinutes))
    },
    [simulatedMinutes],
  )

  const openRecordById = useCallback(
    (recordId: string, tab: RecordDetailTab = "Sinh hiệu") => {
      const target = findRecord(effectiveState, recordId)
      if (!target) {
        show("Không tìm thấy hồ sơ nội trú tương ứng.", "error")
        return
      }
      openDetail(target, tab)
    },
    [effectiveState, openDetail, show],
  )

  const pulseBell = () => {
    setBellShake(true)
    if (soundEnabled) {
      try {
        const AudioContextClass =
          window.AudioContext ||
          (window as typeof window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        if (AudioContextClass) {
          const context = new AudioContextClass()
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          oscillator.type = "sine"
          oscillator.frequency.setValueAtTime(880, context.currentTime)
          gain.gain.setValueAtTime(0.08, context.currentTime)
          gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.32)
          oscillator.connect(gain)
          gain.connect(context.destination)
          oscillator.start()
          oscillator.stop(context.currentTime + 0.32)
        }
      } catch {
        // Audio playback may be blocked by browser autoplay policy.
      }
    }
    window.setTimeout(() => setBellShake(false), 900)
  }

  const pushBanner = (alert: VitalAlertItem, nowMs: number) => {
    setBanners((items) =>
      [
        {
          id: `${alert.id}-${nowMs}`,
          recordId: alert.recordId,
          bedCode: alert.bedCode,
          patientName: alert.patientName,
          level: alert.level,
          message: `${alert.parameter} ${alert.value}`,
          time: new Date(nowMs + simulatedMinutes * 60_000).toLocaleTimeString(
            "vi-VN",
            { hour: "2-digit", minute: "2-digit" },
          ),
        },
        ...items,
      ].slice(0, 4),
    )
    setFlashingBedCode(alert.bedCode)
    window.setTimeout(() => setFlashingBedCode(null), 3500)
    if (alert.level === "red") pulseBell()
  }

  // Inpatient handlers with strict permission verification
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
    setBanners((items) =>
      items.filter((banner) => banner.recordId !== dischargedId),
    )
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

  // Vital validation & recording
  const vitalErrors = useMemo(() => {
    const result: Partial<Record<MetricKey | "time", string>> = {}
    const values = Object.fromEntries(
      METRICS.map((item) => [
        item.key,
        form[item.key] === "" ? null : Number(form[item.key]),
      ]),
    ) as unknown as VitalValues
    const bounds: Record<MetricKey, [number, number]> = {
      rr: [8, 60],
      spo2: [50, 100],
      pulse: [30, 250],
      sys: [50, 260],
      dia: [30, 160],
      temp: [30, 45],
    }
    METRICS.forEach(({ key }) => {
      const value = values[key]
      if (
        value !== null &&
        (value < bounds[key][0] ||
          value > bounds[key][1] ||
          (key !== "temp" && !Number.isInteger(value)))
      ) {
        result[key] = "Giá trị nằm ngoài giới hạn sinh lý cho phép."
      }
    })
    if (
      values.sys !== null &&
      values.dia !== null &&
      values.dia >= values.sys
    ) {
      result.sys = "Giá trị nằm ngoài giới hạn sinh lý cho phép."
      result.dia = "Giá trị nằm ngoài giới hạn sinh lý cho phép."
    }
    if (!measuredAt) result.time = "Vui lòng nhập thời gian đo."
    else if (
      new Date(measuredAt).getTime() >
      currentTime + simulatedMinutes * 60_000 + 30_000
    ) {
      result.time = "Thời gian đo không được lớn hơn thời điểm hiện tại."
    }
    return result
  }, [currentTime, form, measuredAt, simulatedMinutes])

  const createAlertFromEvaluation = (
    target: InpatientRecord,
    values: VitalValues,
    result: ReturnType<typeof assessment>,
    nowMs: number,
  ) => {
    const minute = simulatedMinutes
    const violations = METRICS.filter(
      (item) => result.levels[item.key] === result.result,
    )
    const previousState = patientState.current[target.patientCode]
    const escalated = previousState === "yellow" && result.result === "red"
    const retriggered =
      previousState === "normal" &&
      triggerLog.current.some((log) => log.patientId === target.patientCode)
    const duplicate =
      !escalated &&
      violations.some((item) =>
        triggerLog.current.some(
          (log) =>
            log.patientId === target.patientCode &&
            log.key === item.key &&
            log.level === result.result &&
            minute - log.minute < 15,
        ),
      )

    patientState.current[target.patientCode] = result.result
    if (duplicate) {
      return "Cảnh báo tương tự đã được tạo (< 15 phút) nên không tạo cảnh báo trùng. Số liệu mới vẫn được cập nhật trên màn hình."
    }

    const id = `CB-${alertSequence.current++}`
    violations.forEach((item) =>
      triggerLog.current.push({
        patientId: target.patientCode,
        key: item.key,
        level: result.result,
        minute,
      }),
    )
    const item: VitalAlertItem = {
      id,
      recordId: target.id,
      bedCode: target.bedCode ?? "—",
      patientId: target.patientCode,
      patientName: target.patientName,
      level: result.result as "red" | "yellow",
      parameter: violations.map((value) => value.label).join(", "),
      value: violations
        .map((value) => formatValue(value.key, values[value.key]))
        .join(", "),
      time: new Date(nowMs + simulatedMinutes * 60_000).toLocaleTimeString(
        "vi-VN",
        { hour: "2-digit", minute: "2-digit" },
      ),
      acknowledged: false,
    }
    setRawAlerts((items) => [item, ...items])
    if (connection !== "lost") pushBanner(item, nowMs)
    if (escalated) {
      return `Chỉ số xấu đi từ Vàng sang Đỏ: bỏ qua thời gian chống trùng, đã tạo cảnh báo ĐỎ mới ${id} ngay lập tức.`
    }
    if (retriggered) {
      return `Chỉ số đã trở về bình thường rồi vi phạm lại: đặt lại bộ đếm 15 phút và tạo cảnh báo mới ${id}.`
    }
    return `Đã tạo cảnh báo mới ${id} và phát tới toàn khoa.`
  }

  const handleSaveVitals = () => {
    if (!canRecordVitals(user.role)) {
      show("Bạn không có quyền nhập sinh hiệu (403).", "error")
      return
    }
    setTouched(
      Object.fromEntries(
        [...METRICS.map((item) => item.key), "time"].map((key) => [key, true]),
      ),
    )
    if (
      !detailRecord ||
      detailRecord.status !== "treating" ||
      Object.keys(vitalErrors).length > 0
    ) {
      return
    }

    const values = Object.fromEntries(
      METRICS.map((item) => [
        item.key,
        form[item.key] === "" ? null : Number(form[item.key]),
      ]),
    ) as unknown as VitalValues
    const nowMs = getCurrentTimestamp()
    const result = assessment(values)
    let outcome = "Không tạo cảnh báo."
    if (result.result === "normal") {
      patientState.current[detailRecord.patientCode] = "normal"
    } else {
      outcome = createAlertFromEvaluation(detailRecord, values, result, nowMs)
    }

    const id = `SH-26-0${recordSequence.current++}`
    const measuredTimeLabel = new Date(measuredAt).toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    })
    const newRecord: VitalRecord = {
      id,
      recordId: detailRecord.id,
      time: new Date(measuredAt).toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
      ...values,
      recorder: user.name,
      note: vitalNote.trim() || undefined,
    }

    const firstViolation = METRICS.find(
      (item) => result.levels[item.key] === result.result,
    )
    const alertText =
      result.result !== "normal" && firstViolation
        ? `${firstViolation.short} ${formatValue(
            firstViolation.key,
            values[firstViolation.key],
          )} - ${measuredTimeLabel}`
        : undefined

    setHistories((current) => ({
      ...current,
      [detailRecord.id]: [newRecord, ...(current[detailRecord.id] || [])],
    }))
    setSnapshots((current) => ({
      ...current,
      [detailRecord.id]: {
        values,
        measuredAt: measuredTimeLabel,
        status: statusFrom(values),
        alertText,
      },
    }))
    setEvaluation({ values, ...result, outcome })
    show(`Đã lưu phiếu sinh hiệu ${id}`)
    setForm(EMPTY_FORM)
    setVitalNote("")
    setMeasuredAt(nowInput(simulatedMinutes))
    setTouched({})
  }

  // Demo helpers linked to real InpatientState beds & records
  const simulateAlert = (
    bedCode: string,
    level: "red" | "yellow",
    forcePush = false,
  ) => {
    const bed = findBed(effectiveState, bedCode)
    const record = bed?.recordId
      ? findRecord(effectiveState, bed.recordId)
      : effectiveState.records.find((r) => r.status === "treating")
    if (!record || record.status !== "treating" || !record.bedCode) {
      show(
        `Giường ${bedCode} hiện không có người bệnh đang điều trị để phát cảnh báo.`,
        "error",
      )
      return
    }
    const nowMs = getCurrentTimestamp()
    const timeLabel = new Date(
      nowMs + simulatedMinutes * 60_000,
    ).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    const item: VitalAlertItem = {
      id: `CB-${alertSequence.current++}`,
      recordId: record.id,
      bedCode: record.bedCode,
      patientId: record.patientCode,
      patientName: record.patientName,
      level,
      parameter: level === "red" ? "SpO2" : "Mạch / Nhịp thở",
      value: level === "red" ? "88%" : "112 bpm / 22 lần/phút",
      time: timeLabel,
      acknowledged: false,
    }
    setRawAlerts((items) => [item, ...items])
    setSnapshots((current) => {
      const existing = current[record.id]?.values ?? {
        rr: 18,
        spo2: 96,
        pulse: 82,
        sys: 120,
        dia: 80,
        temp: 37.0,
      }
      const nextValues: VitalValues =
        level === "red"
          ? { ...existing, spo2: 88 }
          : { ...existing, pulse: 112, rr: 22 }
      return {
        ...current,
        [record.id]: {
          values: nextValues,
          measuredAt: timeLabel,
          status: level,
          alertText:
            level === "red"
              ? `SpO2 88% - ${timeLabel}`
              : `Mạch 112 · NT 22 - ${timeLabel}`,
        },
      }
    })
    if (forcePush || connection !== "lost") pushBanner(item, nowMs)
  }

  const fillScenario = (scenario: string) => {
    const targetRecord =
      detailRecord && detailRecord.status === "treating"
        ? detailRecord
        : effectiveState.records.find((item) => item.id === "BA-26-0053") ??
          effectiveState.records.find((item) => item.status === "treating")
    if (targetRecord && (!detailRecord || detailTab !== "Sinh hiệu")) {
      openDetail(targetRecord, "Sinh hiệu")
    }
    const values: Record<MetricKey, string> = {
      rr: "16",
      spo2: "98",
      pulse: "78",
      sys: "120",
      dia: "80",
      temp: "36.8",
    }
    if (scenario === "yellow") {
      Object.assign(values, {
        rr: "22",
        spo2: "93",
        pulse: "88",
        sys: "125",
        dia: "80",
        temp: "37.0",
      })
    }
    if (scenario === "red") {
      Object.assign(values, {
        rr: "24",
        spo2: "88",
        pulse: "135",
        sys: "105",
        dia: "70",
        temp: "38.0",
      })
    }
    if (scenario === "missing") {
      Object.assign(values, {
        rr: "",
        spo2: "96",
        pulse: "80",
        sys: "",
        dia: "",
        temp: "",
      })
    }
    if (scenario === "invalid") {
      Object.assign(values, {
        rr: "16",
        spo2: "98",
        pulse: "78",
        sys: "80",
        dia: "95",
        temp: "46.5",
      })
    }
    if (scenario === "oscillate") {
      const step = scenarioStep.oscillate || 0
      Object.assign(values, {
        rr: "22",
        pulse: String([110, 115, 118][step % 3]),
      })
      setScenarioStep((current) => ({ ...current, oscillate: step + 1 }))
    }
    if (scenario === "escalate") {
      const step = scenarioStep.escalate || 0
      Object.assign(
        values,
        step % 2 === 0
          ? { rr: "22", spo2: "92" }
          : { rr: "16", spo2: "89" },
      )
      setScenarioStep((current) => ({ ...current, escalate: step + 1 }))
    }
    if (scenario === "retrigger") {
      const step = scenarioStep.retrigger || 0
      Object.assign(
        values,
        step % 2 === 0
          ? { rr: "16", spo2: "98", pulse: "78" }
          : { rr: "22", spo2: "93", pulse: "110" },
      )
      setScenarioStep((current) => ({ ...current, retrigger: step + 1 }))
    }
    setForm(values)
    setTouched({})
    setEvaluation(null)
  }

  const resetMock = () => {
    resetInpatientState()
    setSnapshots(initialVitalSnapshots())
    setHistories(initialVitalHistories())
    setRawAlerts(initialVitalAlerts(rawState))
    setBanners([])
    setConnection("connected")
    setSimulatedMinutes(0)
    triggerLog.current = []
    patientState.current = {}
    alertSequence.current = 1025
    recordSequence.current = 143
    setEvaluation(null)
    setForm(EMPTY_FORM)
    setMeasuredAt(nowInput(0))
    setDetailRecordId(null)
    show("Đã đặt lại dữ liệu nội trú & sinh hiệu về mặc định.")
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

  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6 lg:p-8">
      {detailRecord ? (
        <InpatientRecordPage
          key={detailRecord.id}
          record={detailRecord}
          bed={findBed(effectiveState, detailRecord.bedCode)}
          role={user.role}
          initialTab={detailTab}
          vitalSnapshot={snapshots[detailRecord.id]}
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
            <VitalEntrySection
              record={detailRecord}
              canEdit={canRecordVitals(user.role)}
              form={form}
              setForm={setForm}
              measuredAt={measuredAt}
              setMeasuredAt={setMeasuredAt}
              note={vitalNote}
              setNote={setVitalNote}
              touched={touched}
              setTouched={setTouched}
              errors={vitalErrors}
              evaluation={evaluation}
              histories={histories[detailRecord.id] || []}
              metric={metric}
              setMetric={setMetric}
              thresholdOpen={thresholdOpen}
              setThresholdOpen={setThresholdOpen}
              onSave={handleSaveVitals}
              onClear={() => {
                setForm(EMPTY_FORM)
                setVitalNote("")
                setTouched({})
                setEvaluation(null)
              }}
            />
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Header & Capacity Summary */}
          <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-deep">
                Nội trú · Sinh hiệu · Điều phối giường
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                Nội trú &amp; giường bệnh
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Quản lý giường, hàng chờ xếp giường, hồ sơ nội trú, sinh hiệu và
                cảnh báo tại cùng một không gian
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                Trống: <span className="text-sm">{counts.empty}</span>
              </span>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                Đang sử dụng:{" "}
                <span className="text-sm">{counts.occupied}</span>
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
                Bảo trì: <span className="text-sm">{counts.maintenance}</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("alerts")}
                className="cursor-pointer rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
              >
                Cảnh báo chưa xác nhận:{" "}
                <span className="text-sm">{unreadCount}</span>
              </button>
            </div>
          </div>

          {/* Unified Filters + Workspace Tabs */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div
              className="flex overflow-x-auto border-b border-slate-200 px-4"
              role="tablist"
              aria-label="Phân khu Nội trú và giường bệnh"
            >
              {TAB_ITEMS.map((tab, index) => {
                const selected = activeTab === tab.id
                const badge =
                  tab.id === "waiting"
                    ? waitingRecords.length
                    : tab.id === "alerts"
                      ? unreadCount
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
                        tab.id === "alerts" && unreadCount > 0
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
          </div>

          {/* Tab Panels */}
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
                vitalSnapshots={snapshots}
                flashingBedCode={flashingBedCode}
                onAllocate={(target) =>
                  openDialog({ kind: "allocate", recordId: target.id })
                }
                onPickEmptyBed={handlePickEmptyBed}
                onTransfer={(target) =>
                  openDialog({ kind: "transfer", recordId: target.id })
                }
                onViewRecord={(target) => openDetail(target, "Diễn biến bệnh")}
                onRecordVitals={(target) => openDetail(target, "Sinh hiệu")}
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
                    {waitingRecords.length} người bệnh đang chờ tiếp nhận giường
                    nội trú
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

          {activeTab === "alerts" && (
            <div
              role="tabpanel"
              id="unified-panel-alerts"
              aria-labelledby="unified-tab-alerts"
            >
              <VitalAlertsPanel
                alerts={filteredAlerts}
                filter={alertFilter}
                onFilter={setAlertFilter}
                onOpenRecord={(recordId) => openRecordById(recordId, "Sinh hiệu")}
                onAcknowledge={(id) =>
                  setRawAlerts((items) =>
                    items.map((item) =>
                      item.id === id ? { ...item, acknowledged: true } : item,
                    ),
                  )
                }
              />
            </div>
          )}
        </div>
      )}

      {/* Existing Dialogs */}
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
        banners={banners}
        onOpenRecord={(recordId) => openRecordById(recordId, "Sinh hiệu")}
        onDismiss={(id) =>
          setBanners((items) => items.filter((banner) => banner.id !== id))
        }
      />

      <VitalDemoPanel
        open={demoOpen}
        setOpen={setDemoOpen}
        simulatedMinutes={simulatedMinutes}
        clockLabel={new Date(
          currentTime + simulatedMinutes * 60_000,
        ).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        })}
        addMinutes={(minutes) => {
          setSimulatedMinutes((value) => value + minutes)
          setMeasuredAt(nowInput(simulatedMinutes + minutes))
        }}
        fillScenario={fillScenario}
        connection={connection}
        onRed={() => simulateAlert("G-KNOI-202A", "red")}
        onYellow={() => simulateAlert("G-KNOI-201B", "yellow")}
        onDisconnect={() => {
          setConnection("lost")
          setRetry(1)
          window.setTimeout(() => setRetry(2), 1000)
          window.setTimeout(() => setRetry(4), 3000)
        }}
        onReconnect={() => {
          setConnection("reconnected")
          simulateAlert("G-KNOI-202A", "red", true)
          simulateAlert("G-KNOI-201B", "yellow", true)
          show("Đã đồng bộ 2 cảnh báo chưa xác nhận bị lỡ trong lúc mất kết nối")
          window.setTimeout(() => setConnection("connected"), 2600)
        }}
        onRefresh={() => {
          setConnection("refreshing")
          window.setTimeout(() => {
            setConnection("reconnected")
            window.setTimeout(() => setConnection("connected"), 2500)
          }, 1400)
        }}
        onReset={resetMock}
      />

      {node}
    </main>
  )
}
