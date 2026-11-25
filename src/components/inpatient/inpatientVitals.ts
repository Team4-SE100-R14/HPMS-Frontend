import type { UserRole } from "@/types/account"
import type { Bed, InpatientRecord, InpatientState } from "@/utils/inpatient"

export type MetricKey = "rr" | "spo2" | "pulse" | "sys" | "dia" | "temp"
export type Level = "normal" | "yellow" | "red" | "missing"
export type VitalStatus = "normal" | "yellow" | "red" | "incomplete"
export type Connection = "connected" | "lost" | "refreshing" | "reconnected"

export interface WardWorkspaceStatus {
  connectionLabel: string
  connectionProblem: boolean
  unread: number
  bellShake: boolean
}

export interface VitalValues {
  rr: number | null
  spo2: number | null
  pulse: number | null
  sys: number | null
  dia: number | null
  temp: number | null
}

export interface VitalRecord extends VitalValues {
  id: string
  recordId: string
  time: string
  recorder: string
  note?: string
}

export interface VitalAlertItem {
  id: string
  recordId: string
  bedCode: string
  patientId: string
  patientName: string
  level: "red" | "yellow"
  parameter: string
  value: string
  time: string
  acknowledged: boolean
}

export interface VitalBanner {
  id: string
  recordId: string
  bedCode: string
  patientName: string
  level: "red" | "yellow"
  message: string
  time: string
}

export interface Evaluation {
  values: VitalValues
  levels: Record<MetricKey, Level>
  red: number
  yellow: number
  missing: number
  result: "red" | "yellow" | "normal"
  outcome: string
}

export const METRICS: {
  key: MetricKey
  label: string
  short: string
  unit: string
  helper: string
}[] = [
  { key: "rr", label: "Nhịp thở", short: "NT", unit: "lần/phút", helper: "Bình thường 12–20" },
  { key: "spo2", label: "SpO2", short: "SpO2", unit: "%", helper: "Bình thường 94–100" },
  { key: "pulse", label: "Mạch", short: "Mạch", unit: "lần/phút", helper: "Bình thường 51–100" },
  { key: "sys", label: "Huyết áp tâm thu", short: "HATT", unit: "mmHg", helper: "Bình thường 101–140" },
  { key: "dia", label: "Huyết áp tâm trương", short: "HATTr", unit: "mmHg", helper: "Bình thường 60–89" },
  { key: "temp", label: "Nhiệt độ", short: "Nhiệt", unit: "°C", helper: "Bình thường 36,1–38,0" },
]

export const EMPTY_VALUES: VitalValues = {
  rr: null,
  spo2: null,
  pulse: null,
  sys: null,
  dia: null,
  temp: null,
}

export const canRecordVitals = (role: UserRole) => role === "nurse"

export function classify(key: MetricKey, value: number | null): Level {
  if (value === null || Number.isNaN(value)) return "missing"
  if (key === "rr")
    return value <= 8 || value >= 25
      ? "red"
      : value <= 11 || value >= 21
        ? "yellow"
        : "normal"
  if (key === "spo2")
    return value <= 91 ? "red" : value <= 93 ? "yellow" : "normal"
  if (key === "pulse")
    return value <= 40 || value >= 131
      ? "red"
      : value <= 50 || value >= 101
        ? "yellow"
        : "normal"
  if (key === "sys")
    return value <= 90 || value >= 220
      ? "red"
      : value <= 100 || value >= 141
        ? "yellow"
        : "normal"
  if (key === "dia")
    return value <= 49 || value >= 120
      ? "red"
      : value <= 59 || value >= 90
        ? "yellow"
        : "normal"
  return value <= 35 || value >= 39.1
    ? "red"
    : value <= 36 || value >= 38.1
      ? "yellow"
      : "normal"
}

export function assessment(values: VitalValues) {
  const levels = Object.fromEntries(
    METRICS.map((metric) => [metric.key, classify(metric.key, values[metric.key])]),
  ) as Record<MetricKey, Level>
  const red = Object.values(levels).filter((level) => level === "red").length
  const yellow = Object.values(levels).filter((level) => level === "yellow").length
  const missing = Object.values(levels).filter((level) => level === "missing").length
  return {
    levels,
    red,
    yellow,
    missing,
    result: red
      ? ("red" as const)
      : yellow >= 2
        ? ("yellow" as const)
        : ("normal" as const),
  }
}

export function statusFrom(values: VitalValues): VitalStatus {
  const result = assessment(values)
  if (result.result !== "normal") return result.result
  return result.missing ? "incomplete" : "normal"
}

export const levelClasses: Record<Level, string> = {
  normal: "border-sptt-stable-border bg-sptt-stable-bg text-sptt-stable",
  yellow: "border-sptt-yellow-border bg-sptt-yellow-bg text-sptt-yellow",
  red: "border-sptt-red-border bg-sptt-red-bg text-sptt-red",
  missing:
    "border-dashed border-sptt-incomplete-border bg-sptt-incomplete-bg text-sptt-incomplete",
}

export const levelLabel: Record<Level, string> = {
  normal: "Bình thường",
  yellow: "Vàng",
  red: "Đỏ",
  missing: "Thiếu",
}

export function formatValue(key: MetricKey, value: number | null, compact = false) {
  if (value === null) return compact ? "—" : "Thiếu"
  const formatted = key === "temp" ? value.toFixed(1).replace(".", ",") : value
  if (compact) return String(formatted)
  const unit = METRICS.find((item) => item.key === key)?.unit || ""
  return `${formatted} ${unit}`
}

export function formValuesFromStrings(
  form: Record<MetricKey, string>,
): VitalValues {
  return Object.fromEntries(
    METRICS.map((item) => [
      item.key,
      form[item.key] === "" ? null : Number(form[item.key]),
    ]),
  ) as unknown as VitalValues
}

export function nowInput(minutes: number) {
  const value = new Date(Date.now() + minutes * 60_000)
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function getCurrentTimestamp(): number {
  return Date.now()
}

export interface RecordVitalSnapshot {
  values: VitalValues
  measuredAt: string
  status: VitalStatus
  alertText?: string
}

const SEED_SNAPSHOTS: Record<string, RecordVitalSnapshot> = {
  "BA-26-0053": {
    values: { rr: 20, spo2: 88, pulse: 96, sys: 128, dia: 82, temp: 37.4 },
    measuredAt: "10:45",
    status: "red",
    alertText: "SpO2 88% - 10:45",
  },
  "BA-26-0057": {
    values: { rr: 22, spo2: 92, pulse: 112, sys: 132, dia: 84, temp: 37.2 },
    measuredAt: "10:42",
    status: "yellow",
    alertText: "SpO2 92% - 10:42",
  },
  "BA-26-0050": {
    values: { rr: 16, spo2: 98, pulse: 78, sys: 120, dia: 80, temp: 36.8 },
    measuredAt: "08:30",
    status: "normal",
  },
  "BA-26-0046": {
    values: { rr: 17, spo2: 96, pulse: 74, sys: null, dia: null, temp: 36.7 },
    measuredAt: "07:55",
    status: "incomplete",
  },
}

export function initialVitalSnapshots(): Record<string, RecordVitalSnapshot> {
  return Object.fromEntries(
    Object.entries(SEED_SNAPSHOTS).map(([recordId, snapshot]) => [
      recordId,
      { ...snapshot, values: { ...snapshot.values } },
    ]),
  )
}

export function initialVitalHistories(): Record<string, VitalRecord[]> {
  return {
    "BA-26-0053": [
      {
        id: "SH-26-0142",
        recordId: "BA-26-0053",
        time: "Hôm nay, 10:45",
        rr: 20,
        spo2: 88,
        pulse: 96,
        sys: 128,
        dia: 82,
        temp: 37.4,
        recorder: "ĐD. Phạm Thị Lan",
      },
      {
        id: "SH-26-0135",
        recordId: "BA-26-0053",
        time: "Hôm nay, 05:40",
        rr: 20,
        spo2: 92,
        pulse: 92,
        sys: 130,
        dia: 84,
        temp: 37.3,
        recorder: "ĐD. Nguyễn Thu Hà",
      },
      {
        id: "SH-26-0122",
        recordId: "BA-26-0053",
        time: "Hôm qua, 23:50",
        rr: 18,
        spo2: 94,
        pulse: 88,
        sys: 132,
        dia: 82,
        temp: 37.1,
        recorder: "ĐD. Nguyễn Thu Hà",
      },
      {
        id: "SH-26-0108",
        recordId: "BA-26-0053",
        time: "Hôm qua, 17:45",
        rr: 17,
        spo2: 96,
        pulse: 84,
        sys: 126,
        dia: 80,
        temp: 36.9,
        recorder: "ĐD. Phạm Thị Lan",
      },
    ],
    "BA-26-0057": [
      {
        id: "SH-26-0141",
        recordId: "BA-26-0057",
        time: "Hôm nay, 10:42",
        rr: 22,
        spo2: 92,
        pulse: 112,
        sys: 132,
        dia: 84,
        temp: 37.2,
        recorder: "ĐD. Phạm Thị Lan",
      },
      {
        id: "SH-26-0130",
        recordId: "BA-26-0057",
        time: "Hôm nay, 06:15",
        rr: 20,
        spo2: 94,
        pulse: 98,
        sys: 128,
        dia: 82,
        temp: 37.1,
        recorder: "ĐD. Nguyễn Thu Hà",
      },
    ],
    "BA-26-0050": [
      {
        id: "SH-26-0139",
        recordId: "BA-26-0050",
        time: "Hôm nay, 08:30",
        rr: 16,
        spo2: 98,
        pulse: 78,
        sys: 120,
        dia: 80,
        temp: 36.8,
        recorder: "ĐD. Phạm Thị Lan",
      },
      {
        id: "SH-26-0126",
        recordId: "BA-26-0050",
        time: "Hôm qua, 20:10",
        rr: 16,
        spo2: 97,
        pulse: 80,
        sys: 124,
        dia: 82,
        temp: 36.9,
        recorder: "ĐD. Nguyễn Thu Hà",
      },
    ],
    "BA-26-0046": [
      {
        id: "SH-26-0137",
        recordId: "BA-26-0046",
        time: "Hôm nay, 07:55",
        rr: 17,
        spo2: 96,
        pulse: 74,
        sys: null,
        dia: null,
        temp: 36.7,
        recorder: "ĐD. Phạm Thị Lan",
      },
    ],
  }
}

export function initialVitalAlerts(state: InpatientState): VitalAlertItem[] {
  const byId = new Map(state.records.map((r) => [r.id, r]))
  const seeds: VitalAlertItem[] = [
    {
      id: "CB-1024",
      recordId: "BA-26-0053",
      bedCode: byId.get("BA-26-0053")?.bedCode ?? "G-KNOI-202A",
      patientId: byId.get("BA-26-0053")?.patientCode ?? "BN-26-0129",
      patientName: byId.get("BA-26-0053")?.patientName ?? "Phạm Quốc Bảo",
      level: "red",
      parameter: "SpO2",
      value: "88%",
      time: "10:45",
      acknowledged: false,
    },
    {
      id: "CB-1023",
      recordId: "BA-26-0057",
      bedCode: byId.get("BA-26-0057")?.bedCode ?? "G-KNOI-201B",
      patientId: byId.get("BA-26-0057")?.patientCode ?? "BN-26-0142",
      patientName: byId.get("BA-26-0057")?.patientName ?? "Trần Thị Bích",
      level: "yellow",
      parameter: "SpO2 / Mạch / Nhịp thở",
      value: "92% · 112 / 22",
      time: "10:42",
      acknowledged: false,
    },
    {
      id: "CB-1019",
      recordId: "BA-26-0050",
      bedCode: byId.get("BA-26-0050")?.bedCode ?? "G-KNOI-201C",
      patientId: byId.get("BA-26-0050")?.patientCode ?? "BN-26-0098",
      patientName: byId.get("BA-26-0050")?.patientName ?? "Nguyễn Văn Minh",
      level: "yellow",
      parameter: "Nhiệt độ",
      value: "38,4°C",
      time: "Hôm qua, 22:10",
      acknowledged: true,
    },
  ]

  return seeds.filter((item) => {
    const rec = byId.get(item.recordId)
    return rec?.status === "treating"
  })
}

/**
 * Resolve active alerts against the current InpatientState so bed codes stay
 * synced on transfer and discharged records no longer hold active alerts.
 */
export function resolveActiveAlerts(
  alerts: VitalAlertItem[],
  state: InpatientState,
): VitalAlertItem[] {
  const byId = new Map<string, InpatientRecord>(
    state.records.map((record) => [record.id, record]),
  )
  return alerts
    .filter((alert) => {
      const record = byId.get(alert.recordId)
      return record?.status === "treating" && Boolean(record.bedCode)
    })
    .map((alert) => {
      const record = byId.get(alert.recordId)!
      return {
        ...alert,
        bedCode: record.bedCode ?? alert.bedCode,
        patientId: record.patientCode,
        patientName: record.patientName,
      }
    })
}

/**
 * Derive effective Bed display metadata combining InpatientState Bed with the
 * latest vital snapshot / active alerts for its assigned record.
 */
export function resolveBedWithVitals(
  bed: Bed,
  snapshots: Record<string, RecordVitalSnapshot>,
): Bed {
  if (bed.status !== "occupied" || !bed.recordId) {
    return bed
  }
  const snapshot = snapshots[bed.recordId]
  if (!snapshot) return bed

  if (snapshot.status === "red") {
    return {
      ...bed,
      alert: "critical",
      alertText: snapshot.alertText ?? bed.alertText ?? `Cảnh báo đỏ · ${snapshot.measuredAt}`,
    }
  }
  if (snapshot.status === "yellow") {
    return {
      ...bed,
      alert: "warning",
      alertText: snapshot.alertText ?? bed.alertText ?? `Cảnh báo vàng · ${snapshot.measuredAt}`,
    }
  }
  return {
    ...bed,
    alert: undefined,
    alertText: undefined,
  }
}
