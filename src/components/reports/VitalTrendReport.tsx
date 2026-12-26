import { useEffect, useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import { Notice } from "@/components/ui/Notice"
import { usePreserveInputFocus } from "@/hooks/usePreserveInputFocus"
import { useReportExport, type ReportExportCallback } from "@/hooks/useReportExport"
import { isAbortError, reportService } from "@/services"
import type {
  VitalTrendParameter,
  VitalTrendQuery,
  VitalTrendReferenceRange,
  VitalTrendReportResponse,
  VitalTrendResolution,
} from "@/types/analytics"
import {
  formatAuditTimestamp,
  formatIntegerVi,
  formatReportError,
} from "@/utils/reports"
import {
  EmptyReport,
  FILTER_CONTROL,
  FILTER_CONTROL_ERROR,
  ReportFilterBar,
  ReportHeading,
  ReportLoadingState,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "./ReportParts"

const PATIENT_CODE_REGEX = /^BN-\d{2}-\d{4}$/

const VITAL_PARAMETER_META: Readonly<
  Record<VitalTrendParameter, { label: string; unit: string }>
> = {
  SYSTOLIC_BP: { label: "Huyết áp tâm thu", unit: "mmHg" },
  DIASTOLIC_BP: { label: "Huyết áp tâm trương", unit: "mmHg" },
  PULSE_RATE: { label: "Mạch", unit: "lần/phút" },
  SPO2: { label: "SpO2", unit: "%" },
  TEMPERATURE: { label: "Nhiệt độ", unit: "°C" },
  RESPIRATORY_RATE: { label: "Nhịp thở", unit: "lần/phút" },
}

const ALL_VITAL_PARAMETERS: readonly VitalTrendParameter[] = [
  "SYSTOLIC_BP",
  "DIASTOLIC_BP",
  "PULSE_RATE",
  "SPO2",
  "TEMPERATURE",
  "RESPIRATORY_RATE",
]

const RESOLUTION_OPTIONS: ReadonlyArray<{
  value: VitalTrendResolution
  label: string
}> = [
  { value: "MONTH", label: "Theo tháng" },
  { value: "QUARTER", label: "Theo quý" },
  { value: "YEAR", label: "Theo năm" },
]

function formatNumberVi(value: number): string {
  return Number.isInteger(value)
    ? formatIntegerVi(value)
    : value.toLocaleString("vi-VN", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2,
      })
}

function formatReferenceRange(
  range: VitalTrendReferenceRange | null,
  unit: string,
): string | null {
  if (!range) return null
  const parts: string[] = []
  if (range.yellowLowMax !== null && range.yellowHighMin !== null) {
    parts.push(
      `Bình thường: ${formatNumberVi(range.yellowLowMax)} – ${formatNumberVi(range.yellowHighMin)} ${unit}`,
    )
  }
  if (range.redLowMax !== null) {
    parts.push(`Đỏ thấp ≤ ${formatNumberVi(range.redLowMax)}`)
  }
  if (range.redHighMin !== null) {
    parts.push(`Đỏ cao ≥ ${formatNumberVi(range.redHighMin)}`)
  }
  return parts.length > 0 ? parts.join(" · ") : null
}

export default function VitalTrendReport({
  onExported,
  onExportError,
}: {
  onExported: ReportExportCallback
  onExportError: (message: string) => void
}) {
  const [patientIdInput, setPatientIdInput] = useState("")
  const [resolution, setResolution] = useState<VitalTrendResolution>("MONTH")
  const [selectedParams, setSelectedParams] = useState<VitalTrendParameter[]>(
    [],
  )
  const [applied, setApplied] = useState<VitalTrendQuery | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const {
    onFocusCapture: handleFilterFocusCapture,
    preserveOnMouseDown: preserveFilterFocusOnMouseDown,
    restoreFocus: restoreFilterFocus,
  } = usePreserveInputFocus()
  const [reloadNonce, setReloadNonce] = useState(0)

  const requestKey = applied
    ? `${applied.patientId}|${applied.resolution}|${(applied.parameters ?? []).join(",")}|${reloadNonce}`
    : ""

  const [fetchState, setFetchState] = useState<{
    settledKey: string
    report: VitalTrendReportResponse | null
    error: string | null
  }>({ settledKey: "", report: null, error: null })

  const loading = Boolean(applied) && fetchState.settledKey !== requestKey
  const report = !applied || loading ? null : fetchState.report
  const fetchError = !applied || loading ? null : fetchState.error

  const { exportingFormat, exportWith } = useReportExport(
    "UC-REPORT-03",
    onExported,
    onExportError,
  )

  useEffect(() => {
    if (!applied) return
    const controller = new AbortController()
    let active = true

    reportService
      .getVitalTrends(applied, { signal: controller.signal })
      .then((res) => {
        if (!active) return
        setFetchState({ settledKey: requestKey, report: res, error: null })
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return
        setFetchState({
          settledKey: requestKey,
          report: null,
          error: formatReportError(err),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [applied, requestKey])

  const toggleParameter = (param: VitalTrendParameter) => {
    setSelectedParams((prev) =>
      prev.includes(param) ? prev.filter((item) => item !== param) : [...prev, param],
    )
  }

  const submitFilters = (event?: FormEvent) => {
    event?.preventDefault()
    restoreFilterFocus()
    const normalized = patientIdInput.trim().toUpperCase()
    if (!PATIENT_CODE_REGEX.test(normalized)) {
      setValidationError(
        "Mã bệnh nhân không hợp lệ. Vui lòng nhập theo định dạng BN-YY-XXXX (ví dụ: BN-26-0001).",
      )
      return
    }
    setPatientIdInput(normalized)
    setValidationError(null)
    setApplied({
      patientId: normalized,
      resolution,
      parameters: selectedParams.length > 0 ? [...selectedParams] : undefined,
    })
  }

  const handleExport = (format: "PDF" | "XLSX") => {
    if (!applied) return
    void exportWith(
      {
        patientId: applied.patientId,
        resolution: applied.resolution,
        parameters: applied.parameters,
      },
      format,
    )
  }

  return (
    <div>
      <ReportHeading
        title="Xu hướng dấu hiệu sinh tồn"
        description="Theo dõi diễn tiến dài hạn các chỉ số sinh tồn của bệnh nhân thuộc quyền phụ trách theo tháng, quý hoặc năm."
        onExport={handleExport}
        exportingFormat={exportingFormat}
        exportDisabled={!report || loading}
      />

      <ReportFilterBar>
        <form
          onSubmit={submitFilters}
          onFocusCapture={handleFilterFocusCapture}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="rpt04-patient-id">Mã bệnh nhân</FieldLabel>
              <input
                id="rpt04-patient-id"
                type="text"
                value={patientIdInput}
                onChange={(e) => {
                  setPatientIdInput(e.target.value)
                  if (validationError) setValidationError(null)
                }}
                placeholder="BN-26-0001"
                className={
                  validationError ? FILTER_CONTROL_ERROR : FILTER_CONTROL
                }
              />
            </div>

            <div>
              <FieldLabel htmlFor="rpt04-resolution">Độ phân giải</FieldLabel>
              <select
                id="rpt04-resolution"
                value={resolution}
                onChange={(e) =>
                  setResolution(e.target.value as VitalTrendResolution)
                }
                className={FILTER_CONTROL}
              >
                {RESOLUTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <Button
                type="submit"
                onMouseDown={preserveFilterFocusOnMouseDown}
                className="h-10 w-full"
              >
                Xem diễn tiến
              </Button>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-text-secondary">
              Chỉ số sinh tồn (để trống để xem tất cả 6 chỉ số)
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_VITAL_PARAMETERS.map((param) => {
                const active = selectedParams.includes(param)
                const meta = VITAL_PARAMETER_META[param]
                return (
                  <button
                    key={param}
                    type="button"
                    onClick={() => toggleParameter(param)}
                    aria-pressed={active}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-brand-primary bg-brand-surface text-brand-deep"
                        : "border-border-strong bg-surface text-text-secondary hover:bg-subsurface"
                    }`}
                  >
                    {meta.label} ({meta.unit})
                  </button>
                )
              })}
            </div>
          </div>

          {validationError && <Notice tone="error">{validationError}</Notice>}
        </form>
      </ReportFilterBar>

      {!applied && (
        <EmptyReport
          icon="document"
          message="Nhập mã bệnh nhân thuộc quyền phụ trách (ví dụ: BN-26-0001) và chọn độ phân giải để xem diễn tiến dấu hiệu sinh tồn."
        />
      )}

      {loading && <ReportLoadingState />}

      {fetchError && (
        <Notice tone="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{fetchError}</span>
            <Button
              variant="secondary"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Thử lại
            </Button>
          </div>
        </Notice>
      )}

      {report && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-subsurface px-4 py-2.5 text-xs text-text-secondary">
            <span>
              Bệnh nhân:{" "}
              <strong className="font-mono text-text-primary">
                {report.patientId}
              </strong>
            </span>
            <span>
              Cập nhật lúc {formatAuditTimestamp(report.generatedAt)}
            </span>
          </div>

          {report.series.length === 0 ? (
            <EmptyReport message="Không có chuỗi dữ liệu sinh tồn nào cho các chỉ số đã chọn." />
          ) : (
            report.series.map((series) => {
              const meta = VITAL_PARAMETER_META[series.parameter]
              const rangeText = formatReferenceRange(
                series.referenceRange,
                meta.unit,
              )
              const recentPoints = series.points.slice(-10).reverse()
              return (
                <ReportPanel
                  key={series.parameter}
                  title={`${meta.label} (${meta.unit})`}
                  subtitle={rangeText ?? "Chưa cấu hình ngưỡng tham chiếu"}
                >
                  <div className="space-y-4 p-5">
                    {!series.trendAvailable && series.message && (
                      <Notice tone="info">{series.message}</Notice>
                    )}
                    {series.pointsTruncated && (
                      <Notice tone="info">
                        Chỉ hiển thị các lần đo gần nhất trong danh sách điểm chi
                        tiết; bảng tổng hợp theo kỳ vẫn tính trên toàn bộ dữ liệu.
                      </Notice>
                    )}

                    {series.buckets.length === 0 ? (
                      <p className="text-sm text-text-muted">
                        Chưa có lần đo nào ghi nhận cho chỉ số này.
                      </p>
                    ) : (
                      <>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left">
                            <thead>
                              <tr className="border-b border-border-subtle bg-subsurface/60">
                                <th className={TH}>Kỳ</th>
                                <th className={TH}>Số lần đo</th>
                                <th className={TH}>Trung bình</th>
                                <th className={TH}>Nhỏ nhất</th>
                                <th className={TH}>Lớn nhất</th>
                                <th className={TH}>Lần cảnh báo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle">
                              {series.buckets.map((bucket) => (
                                <tr key={bucket.period} className={TR_HOVER}>
                                  <td className={`${TD} font-mono font-semibold`}>
                                    {bucket.period}
                                  </td>
                                  <td className={`${TD} tabular-nums`}>
                                    {formatIntegerVi(bucket.count)}
                                  </td>
                                  <td className={`${TD} tabular-nums font-medium`}>
                                    {formatNumberVi(bucket.average)} {meta.unit}
                                  </td>
                                  <td className={`${TD} tabular-nums`}>
                                    {formatNumberVi(bucket.min)}
                                  </td>
                                  <td className={`${TD} tabular-nums`}>
                                    {formatNumberVi(bucket.max)}
                                  </td>
                                  <td className={`${TD} tabular-nums`}>
                                    {bucket.alertedCount > 0 ? (
                                      <span className="inline-flex rounded-full border border-critical-border bg-critical-bg px-2 py-0.5 text-xs font-semibold text-critical-text">
                                        {formatIntegerVi(bucket.alertedCount)}
                                      </span>
                                    ) : (
                                      <span className="text-text-muted">0</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {recentPoints.length > 0 && (
                          <div>
                            <div className="mb-2 text-xs font-semibold text-text-secondary">
                              {recentPoints.length} lần đo gần nhất
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {recentPoints.map((pt) => (
                                <div
                                  key={`${pt.time}-${pt.value}`}
                                  className={`rounded-lg border px-3 py-1.5 text-xs ${
                                    pt.alerted
                                      ? "border-critical-border bg-critical-bg text-critical-text"
                                      : "border-border-subtle bg-subsurface text-text-primary"
                                  }`}
                                >
                                  <span className="font-semibold tabular-nums">
                                    {formatNumberVi(pt.value)} {meta.unit}
                                  </span>
                                  <span className="mx-1.5 text-text-muted">·</span>
                                  <span className="text-text-muted">
                                    {formatAuditTimestamp(pt.time)}
                                  </span>
                                  {pt.alerted && (
                                    <span className="ml-1.5 font-semibold">
                                      (Cảnh báo)
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </ReportPanel>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
