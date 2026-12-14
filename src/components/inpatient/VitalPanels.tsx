import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import Button from "@/components/ui/Button"
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  X,
} from "@/components/ui/Icon"
import Modal from "@/components/ui/Modal"
import { TextArea, TextInput } from "@/components/ui/TextInput"
import { ApiError, getDetailedErrorMessage } from "@/services/apiError"
import {
  CONSCIOUSNESS_OPTIONS,
  formatMonitoringDateTime,
  formatParameterValue,
  fromDateTimeLocalToIso,
  getParameterLimits,
  isBackfillMeasurement,
  MAX_VOID_REASON_LENGTH,
  MIN_VOID_REASON_LENGTH,
  parseVitalFormAndValidate,
  resolveEffectiveMeasuredAtLocal,
  toDateTimeLocalValue,
  validateVoidReason,
  VITAL_PARAMETER_META,
  VITAL_PARAMETER_ORDER,
} from "@/services/monitoringService"
import type { SseConnectionState } from "@/services/sseClient"
import type { PaginationMeta } from "@/types/common"
import type {
  AdmittedPatientResponse,
  ConsciousnessLevel,
  InpatientVitalsContextResponse,
  MedicalAlertResponse,
  RecordVitalsRequest,
  VitalParameterName,
  VitalSignsResponse,
} from "@/types/monitoring"
import {
  classify,
  levelClasses,
  statusFromValues,
  type Level,
  type MetricKey,
  type VitalValues,
} from "./inpatientVitals"

const EMPTY_STRING_VALUES: Record<VitalParameterName, string> = {
  RESPIRATORY_RATE: "",
  SPO2: "",
  PULSE_RATE: "",
  SYSTOLIC_BP: "",
  DIASTOLIC_BP: "",
  TEMPERATURE: "",
}

const PARAM_TO_METRIC_KEY: Record<VitalParameterName, MetricKey> = {
  RESPIRATORY_RATE: "rr",
  SPO2: "spo2",
  PULSE_RATE: "pulse",
  SYSTOLIC_BP: "sys",
  DIASTOLIC_BP: "dia",
  TEMPERATURE: "temp",
}

const VALUE_KEYS: Record<
  VitalParameterName,
  keyof Pick<
    VitalSignsResponse,
    | "respiratoryRate"
    | "spo2"
    | "pulseRate"
    | "systolicBp"
    | "diastolicBp"
    | "temperature"
  >
> = {
  RESPIRATORY_RATE: "respiratoryRate",
  SPO2: "spo2",
  PULSE_RATE: "pulseRate",
  SYSTOLIC_BP: "systolicBp",
  DIASTOLIC_BP: "diastolicBp",
  TEMPERATURE: "temperature",
}

function Chip({ level, children }: { level: Level; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${levelClasses[level]}`}
    >
      {children}
    </span>
  )
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`rounded-xl border border-border-subtle bg-surface shadow-clinical-xs ${className}`}
    >
      {children}
    </section>
  )
}

function toPreviewNumber(
  parameter: VitalParameterName,
  raw: string,
): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized =
    parameter === "TEMPERATURE" ? trimmed.replace(",", ".") : trimmed
  const num = Number(normalized)
  return Number.isFinite(num) ? num : null
}

function VitalEntryFormInner({
  patient,
  context,
  canRecord,
  submitting,
  suppressedParameters,
  onSubmit,
  onSuccess,
}: {
  patient: AdmittedPatientResponse
  context: InpatientVitalsContextResponse | null
  canRecord: boolean
  submitting: boolean
  suppressedParameters?: VitalParameterName[]
  onSubmit: (payload: RecordVitalsRequest) => Promise<VitalSignsResponse>
  onSuccess?: (saved: VitalSignsResponse) => void
}) {
  const [values, setValues] = useState<Record<VitalParameterName, string>>(
    EMPTY_STRING_VALUES,
  )
  const [measuredAtLocal, setMeasuredAtLocal] = useState(() =>
    toDateTimeLocalValue(),
  )
  const [measuredAtTouched, setMeasuredAtTouched] = useState(false)
  const [consciousnessLevel, setConsciousnessLevel] = useState<
    ConsciousnessLevel | ""
  >("")
  const [supplementalOxygen, setSupplementalOxygen] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<VitalParameterName, string>>
  >({})
  const [timeError, setTimeError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [thresholdOpen, setThresholdOpen] = useState(false)

  const limits = getParameterLimits(context?.limits)
  const measuredIso = fromDateTimeLocalToIso(measuredAtLocal)
  const backfillWarning = isBackfillMeasurement(
    measuredIso,
    context?.latestVitals,
  )
  const missingAny = VITAL_PARAMETER_ORDER.some(
    (param) => values[param].trim() === "",
  )

  useEffect(() => {
    if (measuredAtTouched) return
    const syncClock = () => {
      setMeasuredAtLocal(toDateTimeLocalValue())
    }
    const timer = window.setInterval(syncClock, 15_000)
    const onVisibilityOrFocus = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        syncClock()
      }
    }
    window.addEventListener("focus", onVisibilityOrFocus)
    document.addEventListener("visibilitychange", onVisibilityOrFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", onVisibilityOrFocus)
      document.removeEventListener("visibilitychange", onVisibilityOrFocus)
    }
  }, [measuredAtTouched])

  const handleReset = () => {
    setValues(EMPTY_STRING_VALUES)
    setMeasuredAtLocal(toDateTimeLocalValue())
    setMeasuredAtTouched(false)
    setConsciousnessLevel("")
    setSupplementalOxygen(false)
    setFieldErrors({})
    setTimeError(null)
    setFormError(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canRecord || submitting) return

    const effectiveMeasuredAtLocal = resolveEffectiveMeasuredAtLocal(
      measuredAtLocal,
      measuredAtTouched,
    )
    if (!measuredAtTouched) {
      setMeasuredAtLocal(effectiveMeasuredAtLocal)
    }

    const validation = parseVitalFormAndValidate(
      {
        inpatientId: patient.inpatientId,
        measuredAtLocal: effectiveMeasuredAtLocal,
        values,
        consciousnessLevel,
        supplementalOxygen,
      },
      context?.limits,
    )

    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors)
      setTimeError(validation.timeError ?? null)
      setFormError(validation.formError ?? null)
      return
    }

    setFieldErrors({})
    setTimeError(null)
    setFormError(null)

    try {
      const saved = await onSubmit(validation.payload)
      handleReset()
      onSuccess?.(saved)
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        const mapped: Partial<Record<VitalParameterName, string>> = {}
        if (err.fieldErrors.pulseRate)
          mapped.PULSE_RATE = err.fieldErrors.pulseRate
        if (err.fieldErrors.temperature)
          mapped.TEMPERATURE = err.fieldErrors.temperature
        if (err.fieldErrors.systolicBp)
          mapped.SYSTOLIC_BP = err.fieldErrors.systolicBp
        if (err.fieldErrors.diastolicBp)
          mapped.DIASTOLIC_BP = err.fieldErrors.diastolicBp
        if (err.fieldErrors.respiratoryRate)
          mapped.RESPIRATORY_RATE = err.fieldErrors.respiratoryRate
        if (err.fieldErrors.spo2) mapped.SPO2 = err.fieldErrors.spo2
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped)
        }
        if (err.fieldErrors.measuredAt) {
          setTimeError(err.fieldErrors.measuredAt)
        }
      }
      setFormError(
        getDetailedErrorMessage(
          err,
          "Không thể lưu phiếu sinh hiệu. Vui lòng kiểm tra lại dữ liệu.",
        ),
      )
    }
  }

  return (
    <div className="space-y-4">
      {canRecord ? (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-text-primary">
                Nhập phiếu sinh hiệu
              </h2>
              <p className="mt-0.5 text-xs text-text-muted">
                Có thể lưu phiếu một phần khi chưa đo đủ tất cả chỉ số; cần ít nhất một chỉ số hợp lệ.
              </p>
            </div>
            <span className="rounded-lg bg-brand-surface p-2 text-brand-deep">
              <Activity aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>{formError}</span>
            </div>
          )}

          {suppressedParameters && suppressedParameters.length > 0 && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-xs text-cyan-900">
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700"
              />
              <span>
                Chỉ số{" "}
                <strong>
                  {suppressedParameters
                    .map((p) => VITAL_PARAMETER_META[p].label)
                    .join(", ")}
                </strong>{" "}
                đã ghi nhận vào phiếu nhưng được chống trùng cảnh báo trong cửa sổ 15 phút.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <fieldset disabled={submitting} className="space-y-4 disabled:opacity-70">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className="text-sm font-semibold text-text-secondary"
                      htmlFor="monitoring-measured-at"
                    >
                      Thời điểm đo <span className="text-red-600">*</span>
                    </label>
                    <span className="rounded-full bg-subsurface px-2 py-0.5 text-[11px] font-medium text-text-muted">
                      {measuredAtTouched
                        ? "Giờ nhập thủ công"
                        : "Tự cập nhật giờ hiện tại"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMeasuredAtLocal(toDateTimeLocalValue())
                      setMeasuredAtTouched(false)
                      setTimeError(null)
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-subsurface px-2.5 py-1 text-xs font-semibold text-brand-deep transition-colors hover:bg-brand-surface"
                  >
                    <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                    Lấy giờ hiện tại
                  </button>
                </div>
                <TextInput
                  id="monitoring-measured-at"
                  type="datetime-local"
                  step="1"
                  value={measuredAtLocal}
                  onChange={(event) => {
                    setMeasuredAtLocal(event.target.value)
                    setMeasuredAtTouched(true)
                    setTimeError(null)
                  }}
                  className={timeError ? "border-red-400 bg-red-50" : ""}
                />
                {timeError && (
                  <p className="mt-1 text-xs text-red-600">{timeError}</p>
                )}
                {backfillWarning && !timeError && (
                  <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle
                      aria-hidden="true"
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span>
                      Thời điểm đo đang trước phiếu hợp lệ gần nhất (nhập bù hồi cứu). Máy chủ sẽ lưu và phân loại nhưng không phát cảnh báo cho phiếu nhập bù.
                    </span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {VITAL_PARAMETER_ORDER.map((parameter) => {
                  const meta = VITAL_PARAMETER_META[parameter]
                  const bound = limits[parameter]
                  const metricKey = PARAM_TO_METRIC_KEY[parameter]
                  const previewNum = toPreviewNumber(parameter, values[parameter])
                  const level = classify(metricKey, previewNum)
                  const errorMsg = fieldErrors[parameter]
                  const inputId = `vital-input-${parameter}`

                  return (
                    <div key={parameter}>
                      <label
                        htmlFor={inputId}
                        className="mb-1.5 flex items-center justify-between text-sm font-semibold text-text-secondary"
                      >
                        <span>{meta.label}</span>
                        <span
                          aria-hidden="true"
                          className={`h-2.5 w-2.5 rounded-full ${
                            level === "red"
                              ? "bg-red-500"
                              : level === "yellow"
                                ? "bg-amber-500"
                                : level === "normal"
                                  ? "bg-emerald-500"
                                  : "bg-slate-300"
                          }`}
                        />
                      </label>
                      <div className="relative">
                        <TextInput
                          id={inputId}
                          type="number"
                          inputMode={meta.allowDecimal ? "decimal" : "numeric"}
                          step={meta.step}
                          min={bound.min}
                          max={bound.max}
                          value={values[parameter]}
                          onChange={(event) => {
                            const nextVal = event.target.value
                            setValues((prev) => ({
                              ...prev,
                              [parameter]: nextVal,
                            }))
                            if (fieldErrors[parameter]) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                [parameter]: undefined,
                              }))
                            }
                            if (formError) setFormError(null)
                          }}
                          placeholder={`${bound.min}–${bound.max}`}
                          className={`pr-16 font-mono ${
                            errorMsg ? "border-red-400 bg-red-50" : ""
                          }`}
                        />
                        <span className="pointer-events-none absolute right-3 top-3 text-xs font-normal text-text-muted">
                          {bound.unit}
                        </span>
                      </div>
                      <span
                        className={`mt-1 block text-xs ${
                          errorMsg ? "text-red-600" : "text-text-muted"
                        }`}
                      >
                        {errorMsg || `${meta.normalGuide} · Giới hạn ${bound.min}–${bound.max}`}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="monitoring-consciousness"
                    className="mb-1.5 block text-sm font-semibold text-text-secondary"
                  >
                    Tri giác (AVPU)
                  </label>
                  <select
                    id="monitoring-consciousness"
                    value={consciousnessLevel}
                    onChange={(event) =>
                      setConsciousnessLevel(
                        event.target.value as ConsciousnessLevel | "",
                      )
                    }
                    className="h-10 w-full rounded-lg border border-border-subtle bg-surface px-3 text-sm text-text-primary outline-none focus:border-brand-primary"
                  >
                    <option value="">Chưa đánh giá</option>
                    {CONSCIOUSNESS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm font-semibold text-text-secondary">
                    <input
                      type="checkbox"
                      checked={supplementalOxygen}
                      onChange={(event) =>
                        setSupplementalOxygen(event.target.checked)
                      }
                      className="size-4 rounded border-slate-300 text-cyan-700 focus:ring-cyan-600"
                    />
                    <span>Đang thở oxy hỗ trợ</span>
                  </label>
                </div>
              </div>

              {missingAny && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>
                    Chỉ số để trống sẽ được lưu là “Thiếu” và không bao giờ coi là bình thường.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleReset}
                  disabled={submitting}
                >
                  Xóa trắng
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Đang lưu sinh hiệu..." : "Lưu sinh hiệu"}
                </Button>
              </div>
            </fieldset>
          </form>
        </Card>
      ) : (
        <Card className="border-brand-primary bg-brand-surface p-5">
          <div className="flex gap-3 text-brand-deep">
            <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
            <div>
              <h2 className="font-display font-bold">Chế độ chỉ đọc</h2>
              <p className="mt-1 text-sm">
                Chỉ Điều dưỡng hoặc Bác sĩ phụ trách khoa mới có quyền ghi nhận hoặc hủy phiếu sinh hiệu.
              </p>
            </div>
          </div>
        </Card>
      )}

      <VitalThresholdReference open={thresholdOpen} setOpen={setThresholdOpen} />
    </div>
  )
}

export function VitalEntrySection(props: {
  patient: AdmittedPatientResponse
  context: InpatientVitalsContextResponse | null
  canRecord: boolean
  submitting: boolean
  suppressedParameters?: VitalParameterName[]
  onSubmit: (payload: RecordVitalsRequest) => Promise<VitalSignsResponse>
  onSuccess?: (saved: VitalSignsResponse) => void
}) {
  return <VitalEntryFormInner key={props.patient.inpatientId} {...props} />
}

function getSheetStatusChip(record: VitalSignsResponse): {
  level: Level
  label: string
} {
  if (record.voided) {
    return { level: "missing", label: "Đã hủy" }
  }
  const values: VitalValues = {
    rr: record.respiratoryRate,
    spo2: record.spo2,
    pulse: record.pulseRate,
    sys: record.systolicBp,
    dia: record.diastolicBp,
    temp: record.temperature,
  }
  const status = statusFromValues(values)
  if (status === "red") return { level: "red", label: "Cảnh báo đỏ" }
  if (status === "yellow") return { level: "yellow", label: "Cảnh báo vàng" }
  if (
    record.completeness === "INCOMPLETE_VITAL_SIGNS" ||
    status === "incomplete"
  ) {
    return { level: "missing", label: "Thiếu chỉ số" }
  }
  return { level: "normal", label: "Ổn định" }
}

export function VitalHistoryCard({
  items,
  meta,
  loading,
  error,
  includeVoided,
  canVoid,
  onToggleIncludeVoided,
  onPageChange,
  onVoid,
  onRetry,
}: {
  items: VitalSignsResponse[]
  meta: PaginationMeta | null
  loading: boolean
  error: string | null
  includeVoided: boolean
  canVoid: boolean
  onToggleIncludeVoided: (next: boolean) => void
  onPageChange: (page: number) => void
  onVoid: (vitalsId: string, reason: string) => Promise<void>
  onRetry?: () => void
}) {
  const [voidTarget, setVoidTarget] = useState<VitalSignsResponse | null>(null)
  const [voidReason, setVoidReason] = useState("")
  const [voidError, setVoidError] = useState<string | null>(null)
  const [voiding, setVoiding] = useState(false)

  const openVoidModal = (record: VitalSignsResponse) => {
    setVoidTarget(record)
    setVoidReason("")
    setVoidError(null)
  }

  const closeVoidModal = () => {
    if (voiding) return
    setVoidTarget(null)
    setVoidReason("")
    setVoidError(null)
  }

  const handleConfirmVoid = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!voidTarget || voiding) return

    const validationError = validateVoidReason(voidReason)
    if (validationError) {
      setVoidError(validationError)
      return
    }

    setVoiding(true)
    setVoidError(null)
    try {
      await onVoid(voidTarget.vitalsId, voidReason.trim())
      setVoidTarget(null)
      setVoidReason("")
    } catch (err) {
      setVoidError(
        getDetailedErrorMessage(
          err,
          "Không thể hủy phiếu sinh hiệu. Vui lòng thử lại.",
        ),
      )
    } finally {
      setVoiding(false)
    }
  }

  const currentPage = meta?.page ?? 0
  const totalPages = meta?.totalPages ?? (items.length > 0 ? 1 : 0)
  const totalElements = meta?.totalElements ?? items.length

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5">
        <div>
          <h2 className="font-display text-lg font-bold text-text-primary">
            Lịch sử phiếu sinh hiệu
          </h2>
          <p className="mt-1 text-xs text-text-muted">
            Phiếu đã lưu không thể chỉnh sửa hoặc xóa; nếu nhập nhầm chỉ số, thực hiện hủy phiếu kèm lý do để giữ dấu vết kiểm toán.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs font-semibold text-text-secondary">
          <input
            type="checkbox"
            checked={includeVoided}
            onChange={(event) => onToggleIncludeVoided(event.target.checked)}
            className="size-4 rounded border-slate-300 text-cyan-700 focus:ring-cyan-600"
          />
          <span>Hiển thị phiếu đã hủy</span>
        </label>
      </div>

      {error ? (
        <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
          <p className="text-sm text-red-700">{error}</p>
          {onRetry && (
            <Button variant="secondary" onClick={onRetry}>
              Thử tải lại
            </Button>
          )}
        </div>
      ) : loading ? (
        <div className="px-5 py-12 text-center text-sm text-text-muted">
          Đang tải lịch sử sinh hiệu...
        </div>
      ) : items.length === 0 ? (
        <div className="px-5 py-12 text-center text-sm text-text-muted">
          Chưa có phiếu sinh hiệu nào cho bệnh nhân này.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] text-left text-xs">
            <thead className="bg-subsurface text-text-muted">
              <tr>
                {[
                  "Mã phiếu",
                  "Thời điểm đo",
                  "Nhịp thở",
                  "SpO2",
                  "Mạch",
                  "Huyết áp",
                  "Nhiệt độ",
                  "AVPU / O2",
                  "Trạng thái",
                  "Thao tác",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap px-3 py-3 font-semibold"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {items.map((record) => {
                const statusChip = getSheetStatusChip(record)
                const sysLevel = classify("sys", record.systolicBp)
                const diaLevel = classify("dia", record.diastolicBp)
                const bpMissingBoth =
                  record.systolicBp === null && record.diastolicBp === null
                const bpLevel: Level = bpMissingBoth
                  ? "missing"
                  : sysLevel === "red" || diaLevel === "red"
                    ? "red"
                    : sysLevel === "yellow" || diaLevel === "yellow"
                      ? "yellow"
                      : record.systolicBp === null || record.diastolicBp === null
                        ? "missing"
                        : "normal"

                return (
                  <tr
                    key={record.vitalsId}
                    className={
                      record.voided
                        ? "bg-slate-50/80 text-text-muted"
                        : "hover:bg-canvas"
                    }
                  >
                    <td className="px-3 py-3 align-top font-mono font-semibold text-brand-deep">
                      <div>{record.vitalsCode}</div>
                      {record.voided && record.voidReason && (
                        <div className="mt-1 max-w-52 font-sans text-[11px] font-normal text-rose-700">
                          Lý do hủy: {record.voidReason}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 align-top">
                      <div>{formatMonitoringDateTime(record.measuredAt)}</div>
                      {record.voided && record.voidedAt && (
                        <div className="mt-0.5 text-[11px] text-rose-600">
                          Hủy lúc {formatMonitoringDateTime(record.voidedAt)}
                        </div>
                      )}
                    </td>
                    {(
                      ["RESPIRATORY_RATE", "SPO2", "PULSE_RATE"] as const
                    ).map((param) => {
                      const val = record[VALUE_KEYS[param]]
                      const level = classify(PARAM_TO_METRIC_KEY[param], val)
                      return (
                        <td key={param} className="px-3 py-3 align-top">
                          <Chip level={level}>
                            {val === null ? "Thiếu" : formatParameterValue(param, val)}
                          </Chip>
                        </td>
                      )
                    })}
                    <td className="px-3 py-3 align-top">
                      <Chip level={bpLevel}>
                        {bpMissingBoth
                          ? "Thiếu"
                          : `${record.systolicBp ?? "—"}/${record.diastolicBp ?? "—"} mmHg`}
                      </Chip>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Chip level={classify("temp", record.temperature)}>
                        {record.temperature === null
                          ? "Thiếu"
                          : formatParameterValue("TEMPERATURE", record.temperature)}
                      </Chip>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 align-top">
                      <div>AVPU: {record.consciousnessLevel ?? "—"}</div>
                      <div className="text-[11px] text-text-muted">
                        {record.supplementalOxygen ? "Thở O2 hỗ trợ" : "Khí phòng"}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Chip level={statusChip.level}>{statusChip.label}</Chip>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 align-top">
                      {!record.voided && canVoid ? (
                        <Button
                          variant="ghost"
                          onClick={() => openVoidModal(record)}
                          className="border border-rose-200 !px-2.5 !py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Hủy phiếu
                        </Button>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalElements > 0 && (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-canvas px-4 py-3 text-xs text-text-secondary">
          <span>
            Tổng <strong>{totalElements}</strong> phiếu sinh hiệu
            {totalPages > 1 ? ` · Trang ${currentPage + 1}/${totalPages}` : ""}
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                disabled={!meta?.hasPrevious || loading}
                onClick={() => onPageChange(currentPage - 1)}
                className="inline-flex items-center gap-1 !px-2.5 !py-1 text-xs"
              >
                <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
                Trước
              </Button>
              <Button
                variant="secondary"
                disabled={!meta?.hasNext || loading}
                onClick={() => onPageChange(currentPage + 1)}
                className="inline-flex items-center gap-1 !px-2.5 !py-1 text-xs"
              >
                Sau
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </footer>
      )}

      {voidTarget && (
        <Modal
          titleId="void-vitals-modal-title"
          descriptionId="void-vitals-modal-desc"
          dismissible={!voiding}
          onClose={closeVoidModal}
          widthClass="max-w-lg"
        >
          <form onSubmit={handleConfirmVoid}>
            <div className="border-b border-border-subtle px-6 py-5">
              <h3
                id="void-vitals-modal-title"
                className="font-display text-lg font-bold text-text-primary"
              >
                Xác nhận hủy phiếu {voidTarget.vitalsCode}
              </h3>
              <p
                id="void-vitals-modal-desc"
                className="mt-1.5 text-sm leading-relaxed text-text-secondary"
              >
                Phiếu sau khi hủy sẽ không được dùng cho đánh giá sinh hiệu mới. Các cảnh báo y tế đã phát từ phiếu này vẫn giữ nguyên để nhân viên xác nhận và được gắn nhãn nguồn đã hủy.
              </p>
            </div>

            <div className="space-y-3 px-6 py-5">
              {voidError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {voidError}
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-text-secondary">
                  <label htmlFor="void-vitals-reason">
                    Lý do hủy phiếu <span className="text-red-600">*</span>
                  </label>
                  <span className="font-mono text-text-muted">
                    {voidReason.trim().length}/{MAX_VOID_REASON_LENGTH}
                  </span>
                </div>
                <TextArea
                  id="void-vitals-reason"
                  data-initial-focus
                  rows={3}
                  value={voidReason}
                  maxLength={MAX_VOID_REASON_LENGTH}
                  onChange={(event) => {
                    setVoidReason(event.target.value)
                    if (voidError) setVoidError(null)
                  }}
                  placeholder={`Nhập lý do rõ ràng (tối thiểu ${MIN_VOID_REASON_LENGTH} ký tự, ví dụ: Nhập nhầm chỉ số SpO2 của giường bên cạnh)`}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border-subtle bg-canvas px-6 py-4">
              <Button
                type="button"
                variant="ghost"
                onClick={closeVoidModal}
                disabled={voiding}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                disabled={voiding}
                className="!bg-rose-600 text-white hover:!bg-rose-700"
              >
                {voiding ? "Đang hủy phiếu..." : "Xác nhận hủy phiếu"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  )
}

export function VitalThresholdReference({
  open,
  setOpen,
}: {
  open: boolean
  setOpen: (value: boolean) => void
}) {
  const rows = [
    ["Nhịp thở (lần/phút)", "≤ 8 hoặc ≥ 25", "9–11 hoặc 21–24", "12–20"],
    ["SpO2 (%)", "≤ 91", "92–93", "94–100"],
    ["Mạch (lần/phút)", "≤ 40 hoặc ≥ 131", "41–50 hoặc 101–130", "51–100"],
    [
      "Huyết áp tâm thu (mmHg)",
      "≤ 90 hoặc ≥ 220",
      "91–100 hoặc 141–219",
      "101–140",
    ],
    [
      "Huyết áp tâm trương (mmHg)",
      "≤ 49 hoặc ≥ 120",
      "50–59 hoặc 90–119",
      "60–89",
    ],
    [
      "Nhiệt độ (°C)",
      "≤ 35,0 hoặc ≥ 39,1",
      "35,1–36,0 hoặc 38,1–39,0",
      "36,1–38,0",
    ],
  ]

  return (
    <Card className="overflow-hidden">
      <Button
        variant="ghost"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between !rounded-none p-5 text-left"
      >
        <span>
          <strong className="font-display text-base">
            Tham chiếu ngưỡng cảnh báo đơn thông số
          </strong>
          <span className="ml-2 text-xs font-normal text-text-muted">
            (R1/R2/R3 · Chỉ đọc)
          </span>
        </span>
        <span className={`transition-transform ${open ? "rotate-90" : ""}`}>
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </span>
      </Button>
      {open && (
        <div className="border-t border-border-subtle p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subsurface">
                <tr>
                  <th className="px-3 py-2">Chỉ số</th>
                  <th className="px-3 py-2 text-red-700">Đỏ</th>
                  <th className="px-3 py-2 text-amber-700">Vàng</th>
                  <th className="px-3 py-2 text-emerald-700">Bình thường</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, index) => (
                      <td
                        key={cell}
                        className={`px-3 py-2 ${index === 0 ? "font-semibold" : "font-mono"}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 rounded-lg bg-subsurface p-3 text-xs text-text-secondary">
            R1: từ 1 chỉ số Đỏ phát cảnh báo ĐỎ. R2: không có chỉ số Đỏ và có từ 2 chỉ số Vàng phát cảnh báo VÀNG. Chống trùng 15 phút theo bệnh nhân + chỉ số + mức độ; leo thang Vàng → Đỏ bỏ qua chống trùng.
          </p>
        </div>
      )}
    </Card>
  )
}

function formatAlertParams(alert: MedicalAlertResponse): string {
  if (alert.parameters.length === 0) return "Cảnh báo sinh hiệu"
  return alert.parameters
    .map(
      (item) =>
        `${VITAL_PARAMETER_META[item.parameter].shortLabel}: ${formatParameterValue(item.parameter, item.value)}`,
    )
    .join(" · ")
}

export function VitalAlertsPanel({
  alerts,
  loading,
  error,
  sseState,
  lastEventId,
  resyncing,
  acknowledgingId,
  onAcknowledge,
  onOpenPatient,
  onRefresh,
}: {
  alerts: MedicalAlertResponse[]
  loading: boolean
  error: string | null
  sseState: SseConnectionState
  lastEventId: string | null
  resyncing: boolean
  acknowledgingId: string | null
  onAcknowledge: (alertId: string) => Promise<void>
  onOpenPatient: (inpatientId: string) => void
  onRefresh: () => void
}) {
  const [severityFilter, setSeverityFilter] = useState<"ALL" | "RED" | "YELLOW">(
    "ALL",
  )
  const [ackError, setAckError] = useState<string | null>(null)

  const filtered = alerts.filter((item) =>
    severityFilter === "ALL" ? true : item.severity === severityFilter,
  )

  const sseLabel =
    sseState === "open"
      ? "Trực tuyến"
      : sseState === "connecting"
        ? "Đang kết nối..."
        : sseState === "reconnecting"
          ? "Đang kết nối lại..."
          : "Mất kết nối"

  const sseBadgeClass =
    sseState === "open"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : sseState === "reconnecting" || sseState === "connecting"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-rose-200 bg-rose-50 text-rose-700"

  const handleAck = async (alertId: string) => {
    setAckError(null)
    try {
      await onAcknowledge(alertId)
    } catch (err) {
      setAckError(
        getDetailedErrorMessage(err, "Không thể xác nhận cảnh báo. Vui lòng thử lại."),
      )
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-4">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Lọc mức độ cảnh báo"
        >
          {(
            [
              ["ALL", `Tất cả (${alerts.length})`],
              [
                "RED",
                `Cảnh báo ĐỎ (${alerts.filter((a) => a.severity === "RED").length})`,
              ],
              [
                "YELLOW",
                `Cảnh báo VÀNG (${alerts.filter((a) => a.severity === "YELLOW").length})`,
              ],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              variant="ghost"
              aria-pressed={severityFilter === id}
              onClick={() => setSeverityFilter(id)}
              className={`rounded-full border !px-3 !py-1.5 text-xs ${
                severityFilter === id
                  ? "border-brand-primary bg-brand-surface text-brand-deep"
                  : "border-border-subtle"
              }`}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${sseBadgeClass}`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                sseState === "open"
                  ? "bg-emerald-500"
                  : sseState === "closed"
                    ? "bg-rose-500"
                    : "bg-amber-500"
              }`}
            />
            SSE: {sseLabel}
          </span>
          {lastEventId && (
            <span className="rounded-full border border-border-subtle bg-subsurface px-2.5 py-1 font-mono text-[11px] text-text-muted">
              Event #{lastEventId}
            </span>
          )}
          <Button
            variant="secondary"
            disabled={resyncing || loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 !px-3 !py-1.5 text-xs"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${resyncing ? "animate-spin" : ""}`}
            />
            {resyncing ? "Đang đồng bộ..." : "Đồng bộ lại"}
          </Button>
        </div>
      </div>

      {ackError && (
        <div
          role="alert"
          className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
        >
          {ackError}
        </div>
      )}

      {error ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <Button variant="secondary" onClick={onRefresh}>
            Thử lại
          </Button>
        </div>
      ) : loading ? (
        <div className="py-14 text-center text-sm text-text-muted">
          Đang tải danh sách cảnh báo y tế...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-14 text-center text-sm text-text-muted">
          Hiện không có cảnh báo y tế chưa xác nhận phù hợp bộ lọc.
        </div>
      ) : (
        <div className="divide-y divide-border-subtle">
          {filtered.map((alert) => {
            const isRed = alert.severity === "RED"
            const ackBusy = acknowledgingId === alert.alertId
            return (
              <div
                key={alert.alertId}
                className="flex flex-col justify-between gap-4 p-4 hover:bg-canvas md:flex-row md:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip level={isRed ? "red" : "yellow"}>
                      {isRed ? "CẢNH BÁO ĐỎ" : "CẢNH BÁO VÀNG"}
                    </Chip>
                    <span className="font-mono text-xs font-bold text-brand-deep">
                      {alert.alertCode}
                    </span>
                    <span className="text-xs text-text-muted">
                      {formatMonitoringDateTime(alert.detectedAt)}
                    </span>
                    {alert.sourceVoided && (
                      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Phiếu nguồn đã hủy
                      </span>
                    )}
                  </div>

                  <div className="text-sm font-semibold text-text-primary">
                    {alert.patientName}{" "}
                    <span className="font-mono text-xs font-normal text-text-muted">
                      ({alert.patientCode})
                    </span>{" "}
                    ·{" "}
                    <span className="text-text-secondary">
                      {alert.location || alert.department}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {alert.parameters.map((param) => (
                      <Chip
                        key={`${alert.alertId}-${param.parameter}`}
                        level={
                          param.level === "RED"
                            ? "red"
                            : param.level === "YELLOW"
                              ? "yellow"
                              : "normal"
                        }
                      >
                        {VITAL_PARAMETER_META[param.parameter].shortLabel}:{" "}
                        {formatParameterValue(param.parameter, param.value)}
                      </Chip>
                    ))}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => onOpenPatient(alert.inpatientId)}
                    className="!px-3 !py-1.5 text-xs"
                  >
                    Xem sinh hiệu
                  </Button>
                  <Button
                    disabled={ackBusy}
                    onClick={() => handleAck(alert.alertId)}
                    className="!px-3 !py-1.5 text-xs"
                  >
                    {ackBusy ? "Đang xác nhận..." : "Xác nhận tiếp nhận"}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export function VitalBanners({
  banners,
  acknowledgingId,
  onOpenPatient,
  onAcknowledge,
  onDismiss,
}: {
  banners: MedicalAlertResponse[]
  acknowledgingId: string | null
  onOpenPatient: (inpatientId: string) => void
  onAcknowledge: (alertId: string) => Promise<void>
  onDismiss: (alertId: string) => void
}) {
  if (banners.length === 0) return null

  const bannerNode = (
    <div
      className="fixed right-5 top-20 z-[var(--z-sse-alert)] flex w-96 max-w-[calc(100vw-2.5rem)] flex-col gap-2"
      aria-live="assertive"
    >
      {banners.map((alert) => {
        const isRed = alert.severity === "RED"
        const ackBusy = acknowledgingId === alert.alertId
        return (
          <div
            key={alert.alertId}
            className={`rounded-2xl border border-l-4 bg-surface p-4 shadow-clinical-lg ${
              isRed
                ? "border-sptt-red-border border-l-sptt-red-border"
                : "border-sptt-yellow-border border-l-sptt-yellow-border"
            }`}
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 ${isRed ? "text-red-600" : "text-amber-600"}`}
              >
                <AlertTriangle aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p
                    className={`text-xs font-bold ${
                      isRed ? "text-red-700" : "text-amber-700"
                    }`}
                  >
                    [{isRed ? "NGUY HIỂM · ĐỎ" : "CẢNH BÁO · VÀNG"}] ·{" "}
                    {formatMonitoringDateTime(alert.detectedAt)}
                  </p>
                </div>
                <p className="mt-1 text-sm font-semibold text-text-primary">
                  {alert.patientName} ({alert.patientCode})
                </p>
                <p className="text-xs text-text-muted">
                  {alert.location || alert.department}
                </p>
                <p className="mt-1 text-xs font-medium text-text-secondary">
                  {formatAlertParams(alert)}
                </p>
                {alert.sourceVoided && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">
                    Lưu ý: Phiếu sinh hiệu nguồn đã được hủy
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => onOpenPatient(alert.inpatientId)}
                    className="!px-2.5 !py-1 text-xs"
                  >
                    Xem
                  </Button>
                  <Button
                    disabled={ackBusy}
                    onClick={() => void onAcknowledge(alert.alertId)}
                    className="!px-2.5 !py-1 text-xs"
                  >
                    {ackBusy ? "Đang xác nhận..." : "Xác nhận"}
                  </Button>
                </div>
              </div>
              <Button
                variant="ghost"
                aria-label="Ẩn thông báo tạm thời"
                onClick={() => onDismiss(alert.alertId)}
                className="!-m-2 !p-2"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )

  return typeof document !== "undefined"
    ? createPortal(bannerNode, document.body)
    : bannerNode
}
