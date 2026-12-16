import type { UserRole } from "@/types/account"
import type { BedVitalReadingDto } from "@/types/inpatient"
import type {
  AlertParameterResponse,
  VitalLevelName,
  VitalParameterName,
  VitalSignsResponse,
} from "@/types/monitoring"

export type MetricKey = "rr" | "spo2" | "pulse" | "sys" | "dia" | "temp"
export type Level = "normal" | "yellow" | "red" | "missing"
export type VitalStatus = "normal" | "yellow" | "red" | "incomplete"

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

export interface RecordVitalSnapshot {
  values: VitalValues
  measuredAt: string
  status: VitalStatus
  alertText?: string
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

export const canRecordVitals = (role: UserRole): boolean =>
  role === "nurse" || role === "physician"

export const canAllocateBed = (role: UserRole): boolean =>
  role === "nurse" || role === "physician"

export const canTransferBed = (role: UserRole): boolean =>
  role === "nurse" || role === "physician"

export const canMarkBedReady = (role: UserRole): boolean =>
  role === "nurse" || role === "physician"

export const canRecordProgressNote = (role: UserRole): boolean =>
  role === "physician"

export const canDischargeInpatient = (role: UserRole): boolean =>
  role === "physician"

export const canAdmitInpatient = (role: UserRole): boolean =>
  role === "physician"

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

export function statusFromValues(values: VitalValues): VitalStatus {
  const levels = METRICS.map((metric) => classify(metric.key, values[metric.key]))
  if (levels.some((level) => level === "red")) return "red"
  if (levels.filter((level) => level === "yellow").length >= 2) return "yellow"
  if (levels.some((level) => level === "missing")) return "incomplete"
  return "normal"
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

export function beLevelToUiLevel(level: VitalLevelName): Level {
  switch (level) {
    case "RED":
      return "red"
    case "YELLOW":
      return "yellow"
    case "NORMAL":
      return "normal"
    case "MISSING":
      return "missing"
  }
}

export function formatValue(key: MetricKey, value: number | null, compact = false) {
  if (value === null) return compact ? "—" : "Thiếu"
  const formatted = key === "temp" ? value.toFixed(1).replace(".", ",") : value
  if (compact) return String(formatted)
  const unit = METRICS.find((item) => item.key === key)?.unit || ""
  return `${formatted} ${unit}`
}

const PARAM_TO_METRIC: Record<VitalParameterName, MetricKey> = {
  RESPIRATORY_RATE: "rr",
  SPO2: "spo2",
  PULSE_RATE: "pulse",
  SYSTOLIC_BP: "sys",
  DIASTOLIC_BP: "dia",
  TEMPERATURE: "temp",
}

export function readingsToSnapshot(
  measuredAt: string,
  readings: AlertParameterResponse[],
): RecordVitalSnapshot {
  const values: VitalValues = { ...EMPTY_VALUES }
  let redCount = 0
  let yellowCount = 0
  let missingCount = 0
  let firstAlertLabel: string | undefined

  for (const reading of readings) {
    const key = PARAM_TO_METRIC[reading.parameter]
    values[key] = reading.value
    if (reading.level === "RED") {
      redCount += 1
      if (!firstAlertLabel) {
        const meta = METRICS.find((item) => item.key === key)
        firstAlertLabel = `${meta?.short ?? key} ${formatValue(key, reading.value)}`
      }
    } else if (reading.level === "YELLOW") {
      yellowCount += 1
      if (!firstAlertLabel) {
        const meta = METRICS.find((item) => item.key === key)
        firstAlertLabel = `${meta?.short ?? key} ${formatValue(key, reading.value)}`
      }
    } else if (reading.level === "MISSING") {
      missingCount += 1
    }
  }

  const status: VitalStatus =
    readings.length === 0
      ? "incomplete"
      : redCount > 0
        ? "red"
        : yellowCount >= 2
          ? "yellow"
          : missingCount > 0
            ? "incomplete"
            : "normal"

  return {
    values,
    measuredAt,
    status,
    alertText: firstAlertLabel,
  }
}

export function vitalSignsToSnapshot(vitals: VitalSignsResponse): RecordVitalSnapshot {
  const values: VitalValues = {
    rr: vitals.respiratoryRate,
    spo2: vitals.spo2,
    pulse: vitals.pulseRate,
    sys: vitals.systolicBp,
    dia: vitals.diastolicBp,
    temp: vitals.temperature,
  }
  const status = statusFromValues(values)
  return {
    values,
    measuredAt: vitals.measuredAt,
    status,
  }
}

const VALID_LEVELS = new Set<string>(["NORMAL", "YELLOW", "RED", "MISSING"])
const VALID_PARAMS = new Set<string>(Object.keys(PARAM_TO_METRIC))

/**
 * Convert `BedCardResponse.readings` / `BedDetailResponse.readings` into a `RecordVitalSnapshot`.
 */
export function bedReadingsToSnapshot(
  measuredAt: string | null | undefined,
  readings: readonly BedVitalReadingDto[] | undefined,
): RecordVitalSnapshot | undefined {
  if (!readings || readings.length === 0) return undefined
  const converted: AlertParameterResponse[] = []
  for (const reading of readings) {
    if (!VALID_PARAMS.has(reading.parameter)) continue
    const rawText =
      reading.value === null || reading.value === undefined
        ? ""
        : String(reading.value).trim()
    const raw = rawText === "" ? null : Number(rawText.replace(",", "."))
    const numeric = raw !== null && Number.isFinite(raw) ? raw : null
    const level: VitalLevelName = VALID_LEVELS.has(reading.level)
      ? (reading.level as VitalLevelName)
      : numeric === null
        ? "MISSING"
        : "NORMAL"
    converted.push({
      parameter: reading.parameter as VitalParameterName,
      value: numeric,
      level,
    })
  }
  if (converted.length === 0) return undefined
  return readingsToSnapshot(measuredAt ?? "", converted)
}
