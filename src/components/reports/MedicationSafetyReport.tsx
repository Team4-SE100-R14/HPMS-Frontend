import { useEffect, useMemo, useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { Notice } from "@/components/ui/Notice"
import Pagination from "@/components/ui/Pagination"
import TextInput from "@/components/ui/TextInput"
import { usePreserveInputFocus } from "@/hooks/usePreserveInputFocus"
import { useReportExport, type ReportExportCallback } from "@/hooks/useReportExport"
import {
  isAbortError,
  MEDICATION_SAFETY_MAX_CASE_LIST,
  reportService,
} from "@/services"
import type { AuthUser } from "@/types/account"
import type {
  MedicationSafetyQuery,
  MedicationSafetyReportResponse,
  ReportDdiSeverity,
} from "@/types/analytics"
import {
  DDI_SEVERITY_META,
  formatAuditTimestamp,
  formatIntegerVi,
  formatPercentVi,
  formatReportError,
  getDefaultReportDateRange,
  getHospitalTodayIso,
  validateReportDateRange,
} from "@/utils/reports"
import {
  BarList,
  EmptyReport,
  FILTER_CONTROL,
  FILTER_CONTROL_ERROR,
  ReportFilterBar,
  ReportHeading,
  ReportKpi,
  ReportLoadingState,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "./ReportParts"

const SEVERITIES: readonly ReportDdiSeverity[] = ["SEVERE", "MODERATE", "MILD"]

function SeverityBadge({ severity }: { severity: ReportDdiSeverity | null }) {
  if (!severity) {
    return <span className="text-xs text-text-muted">—</span>
  }
  const meta = DDI_SEVERITY_META[severity]
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  )
}

export default function MedicationSafetyReport({
  user,
  onExported,
  onExportError,
}: {
  user: AuthUser
  onExported: ReportExportCallback
  onExportError: (message: string) => void
}) {
  const initialRange = useMemo(() => getDefaultReportDateRange(30), [])
  const isAdmin = user.role === "admin"

  const [from, setFrom] = useState(initialRange.from)
  const [to, setTo] = useState(initialRange.to)
  const [severities, setSeverities] = useState<ReportDdiSeverity[]>([])
  const [doctorId, setDoctorId] = useState("")
  const [medication, setMedication] = useState("")
  const [applied, setApplied] = useState<MedicationSafetyQuery>(() => ({
    from: initialRange.from,
    to: initialRange.to,
    severity: [],
    doctorId: "",
    medication: "",
  }))
  const [validationError, setValidationError] = useState<string | null>(null)
  const {
    onFocusCapture: handleFilterFocusCapture,
    preserveOnMouseDown: preserveFilterFocusOnMouseDown,
    restoreFocus: restoreFilterFocus,
  } = usePreserveInputFocus()
  const [reloadNonce, setReloadNonce] = useState(0)

  const requestKey = `${applied.from}|${applied.to}|${(applied.severity ?? []).join(",")}|${applied.doctorId ?? ""}|${applied.medication ?? ""}|${reloadNonce}`
  const [fetchState, setFetchState] = useState<{
    settledKey: string
    report: MedicationSafetyReportResponse | null
    error: string | null
  }>({ settledKey: "", report: null, error: null })

  const loading = fetchState.settledKey !== requestKey
  const report = loading ? null : fetchState.report
  const fetchError = loading ? null : fetchState.error

  const [pairPage, setPairPage] = useState(1)
  const [pairPageSize, setPairPageSize] = useState(5)
  const [overridePage, setOverridePage] = useState(1)
  const [overridePageSize, setOverridePageSize] = useState(5)
  const [doctorPage, setDoctorPage] = useState(1)
  const [doctorPageSize, setDoctorPageSize] = useState(5)
  const [missingPage, setMissingPage] = useState(1)
  const [missingPageSize, setMissingPageSize] = useState(5)

  const { exportingFormat, exportWith } = useReportExport(
    "UC-REPORT-04",
    onExported,
    onExportError,
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    reportService
      .getMedicationSafety(applied, { signal: controller.signal })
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

  const toggleSeverity = (item: ReportDdiSeverity) => {
    setSeverities((prev) =>
      prev.includes(item) ? prev.filter((s) => s !== item) : [...prev, item],
    )
  }

  const submitFilters = (event?: FormEvent) => {
    event?.preventDefault()
    restoreFilterFocus()
    const error = validateReportDateRange(from, to)
    if (error) {
      setValidationError(error)
      return
    }
    setValidationError(null)
    setPairPage(1)
    setOverridePage(1)
    setDoctorPage(1)
    setMissingPage(1)
    const next: MedicationSafetyQuery = {
      from: from.trim(),
      to: to.trim(),
      severity: [...severities],
      doctorId: isAdmin ? doctorId.trim() : "",
      medication: medication.trim(),
    }
    const sameSeverity =
      (next.severity ?? []).length === (applied.severity ?? []).length &&
      (next.severity ?? []).every((s, idx) => s === (applied.severity ?? [])[idx])
    if (
      next.from === applied.from &&
      next.to === applied.to &&
      sameSeverity &&
      next.doctorId === applied.doctorId &&
      next.medication === applied.medication
    ) {
      setReloadNonce((n) => n + 1)
    } else {
      setApplied(next)
    }
  }

  const topPairs = report?.topPairs ?? []
  const overrides = report?.overrides ?? []
  const doctors = report?.doctors ?? []
  const missingChecks = report?.missingChecks ?? []

  const totalPairPages = Math.max(1, Math.ceil(topPairs.length / pairPageSize))
  const safePairPage = Math.min(pairPage, totalPairPages)
  const totalOverridePages = Math.max(
    1,
    Math.ceil(overrides.length / overridePageSize),
  )
  const safeOverridePage = Math.min(overridePage, totalOverridePages)
  const totalDoctorPages = Math.max(1, Math.ceil(doctors.length / doctorPageSize))
  const safeDoctorPage = Math.min(doctorPage, totalDoctorPages)
  const totalMissingPages = Math.max(
    1,
    Math.ceil(missingChecks.length / missingPageSize),
  )
  const safeMissingPage = Math.min(missingPage, totalMissingPages)

  const pagedPairs = topPairs.slice(
    (safePairPage - 1) * pairPageSize,
    safePairPage * pairPageSize,
  )
  const pagedOverrides = overrides.slice(
    (safeOverridePage - 1) * overridePageSize,
    safeOverridePage * overridePageSize,
  )
  const pagedDoctors = doctors.slice(
    (safeDoctorPage - 1) * doctorPageSize,
    safeDoctorPage * doctorPageSize,
  )
  const pagedMissing = missingChecks.slice(
    (safeMissingPage - 1) * missingPageSize,
    safeMissingPage * missingPageSize,
  )

  const today = getHospitalTodayIso()
  const inputClass = validationError ? FILTER_CONTROL_ERROR : FILTER_CONTROL
  const canExport =
    !loading && !fetchError && !validationError && Boolean(report && !report.empty)

  const compliancePct =
    report && report.lockedPrescriptions > 0
      ? (report.checkedPrescriptions * 100) / report.lockedPrescriptions
      : null

  const warningTotal = report
    ? report.warnings.severe + report.warnings.moderate + report.warnings.mild
    : 0

  const severityRows = report
    ? [
        {
          label: `${DDI_SEVERITY_META.SEVERE.label} (${formatIntegerVi(report.warnings.severe)})`,
          value: formatPercentVi(
            warningTotal > 0 ? (report.warnings.severe / warningTotal) * 100 : 0,
          ),
          percent:
            warningTotal > 0 ? (report.warnings.severe / warningTotal) * 100 : 0,
          color: DDI_SEVERITY_META.SEVERE.barColor,
        },
        {
          label: `${DDI_SEVERITY_META.MODERATE.label} (${formatIntegerVi(report.warnings.moderate)})`,
          value: formatPercentVi(
            warningTotal > 0
              ? (report.warnings.moderate / warningTotal) * 100
              : 0,
          ),
          percent:
            warningTotal > 0
              ? (report.warnings.moderate / warningTotal) * 100
              : 0,
          color: DDI_SEVERITY_META.MODERATE.barColor,
        },
        {
          label: `${DDI_SEVERITY_META.MILD.label} (${formatIntegerVi(report.warnings.mild)})`,
          value: formatPercentVi(
            warningTotal > 0 ? (report.warnings.mild / warningTotal) * 100 : 0,
          ),
          percent:
            warningTotal > 0 ? (report.warnings.mild / warningTotal) * 100 : 0,
          color: DDI_SEVERITY_META.MILD.barColor,
        },
      ]
    : []

  return (
    <div>
      <ReportHeading
        title="An toàn dùng thuốc"
        onExport={(format) =>
          void exportWith(
            {
              from: applied.from,
              to: applied.to,
              severity:
                applied.severity && applied.severity.length > 0
                  ? applied.severity
                  : undefined,
              doctorId: applied.doctorId || undefined,
              medication: applied.medication || undefined,
            },
            format,
          )
        }
        exportingFormat={exportingFormat}
        exportDisabled={!canExport}
      />

      <ReportFilterBar>
        <form
          onSubmit={submitFilters}
          onFocusCapture={handleFilterFocusCapture}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div>
              <FieldLabel htmlFor="rpt06-from">Từ ngày</FieldLabel>
              <input
                id="rpt06-from"
                type="date"
                max={today}
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setValidationError(null)
                }}
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="rpt06-to">Đến ngày</FieldLabel>
              <input
                id="rpt06-to"
                type="date"
                max={today}
                value={to}
                onChange={(event) => {
                  setTo(event.target.value)
                  setValidationError(null)
                }}
                className={inputClass}
              />
            </div>
            {isAdmin ? (
              <div>
                <FieldLabel htmlFor="rpt06-doctor">Mã bác sĩ</FieldLabel>
                <TextInput
                  id="rpt06-doctor"
                  value={doctorId}
                  onChange={(event) => setDoctorId(event.target.value)}
                  placeholder="VD: NV-BS-001"
                />
              </div>
            ) : (
              <div className="flex h-10 items-center rounded-lg border border-border-subtle bg-subsurface px-3 text-xs font-semibold text-text-secondary">
                Phạm vi: Đơn thuốc của bác sĩ hiện tại
              </div>
            )}
            <div>
              <FieldLabel htmlFor="rpt06-medication">
                Thuốc / hoạt chất
              </FieldLabel>
              <TextInput
                id="rpt06-medication"
                value={medication}
                onChange={(event) => setMedication(event.target.value)}
                placeholder="VD: Warfarin, Amoxicillin..."
              />
            </div>
            <Button
              type="submit"
              variant="report"
              onMouseDown={preserveFilterFocusOnMouseDown}
              disabled={loading}
            >
              Tạo báo cáo
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-text-secondary">
              Mức độ cảnh báo:
            </span>
            {SEVERITIES.map((sev) => {
              const active = severities.includes(sev)
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => toggleSeverity(sev)}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-full border px-3 py-1 font-heading text-xs font-semibold transition ${
                    active
                      ? "border-brand-primary bg-brand-surface text-brand-deep"
                      : "border-border-strong bg-surface text-text-secondary hover:bg-subsurface"
                  }`}
                >
                  {DDI_SEVERITY_META[sev].label}
                </button>
              )
            })}
            <span className="text-xs text-text-muted">
              (Không chọn = tất cả mức độ)
            </span>
          </div>

          <p
            className={`flex items-center gap-2 text-xs ${
              validationError
                ? "font-semibold text-critical"
                : "text-text-muted"
            }`}
          >
            {validationError && <NamedIcon name="alert" className="size-4" />}
            {validationError ??
              "Thống kê dựa trên các đơn thuốc đã khóa và kết quả kiểm tra an toàn lưu trên hệ thống."}
          </p>
        </form>
      </ReportFilterBar>

      {loading ? (
        <ReportLoadingState />
      ) : fetchError ? (
        <Notice tone="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{fetchError}</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Thử lại
            </Button>
          </div>
        </Notice>
      ) : !report || report.empty ? (
        <EmptyReport message="Không có đơn thuốc đã khóa nào trong khoảng thời gian và bộ lọc đã chọn." />
      ) : (
        <div className="space-y-6">
          {report.unresolvedSevere > 0 && (
            <Notice tone="error">
              Cảnh báo nghiêm trọng: phát hiện{" "}
              <strong>{formatIntegerVi(report.unresolvedSevere)}</strong> đơn thuốc
              đã khóa nhưng còn tồn tại cảnh báo dị ứng/tương tác nghiêm trọng
              hoặc quyết định chặn chưa được xử lý.
            </Notice>
          )}
          {(report.missingCheckCount > 0 ||
            report.overridesWithoutReason > 0 ||
            report.unreadableChecks > 0) && (
            <Notice tone="warning">
              Phát hiện vấn đề tuân thủ:{" "}
              <strong>{formatIntegerVi(report.missingCheckCount)}</strong> đơn
              thiếu kiểm tra an toàn,{" "}
              <strong>{formatIntegerVi(report.overridesWithoutReason)}</strong> ca
              ghi đè thiếu lý do lâm sàng
              {report.unreadableChecks > 0
                ? `, ${formatIntegerVi(report.unreadableChecks)} bản ghi kiểm tra không đọc được`
                : ""}
              .
            </Notice>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <ReportKpi
              label="Đơn thuốc đã khóa"
              value={formatIntegerVi(report.lockedPrescriptions)}
              tone="blue"
            />
            <ReportKpi
              label="Đã kiểm tra an toàn"
              value={formatIntegerVi(report.checkedPrescriptions)}
              tone="green"
              note={`Tỷ lệ tuân thủ: ${formatPercentVi(compliancePct)}`}
            />
            <ReportKpi
              label="Thiếu kiểm tra an toàn"
              value={formatIntegerVi(report.missingCheckCount)}
              tone={report.missingCheckCount > 0 ? "red" : "green"}
            />
            <ReportKpi
              label="Lượt ghi đè cảnh báo"
              value={formatIntegerVi(report.overrideCount)}
              tone="amber"
              note={`Thiếu lý do: ${formatIntegerVi(report.overridesWithoutReason)}`}
            />
            <ReportKpi
              label="Nghiêm trọng chưa xử lý"
              value={formatIntegerVi(report.unresolvedSevere)}
              tone={report.unresolvedSevere > 0 ? "red" : "green"}
            />
          </div>

          <BarList
            title="Cảnh báo theo mức độ"
            subtitle={
              report.unverifiedInteractions > 0
                ? `Còn ${formatIntegerVi(report.unverifiedInteractions)} cảnh báo tương tác chưa xác minh được trong kỳ`
                : undefined
            }
            rows={severityRows}
          />

          <div className="grid gap-6 xl:grid-cols-2">
            <ReportPanel title="Cặp tương tác thường gặp">
              <table className="w-full min-w-[460px]">
                <thead>
                  <tr className="bg-subsurface">
                    <th className={TH}>Cặp hoạt chất</th>
                    <th className={TH}>Mức độ</th>
                    <th className={`${TH} text-right`}>Số lượt</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedPairs.length === 0 ? (
                    <tr>
                      <td
                        className="px-5 py-8 text-center text-sm text-text-muted"
                        colSpan={3}
                      >
                        Không có cặp tương tác nào trong phạm vi lọc.
                      </td>
                    </tr>
                  ) : (
                    pagedPairs.map((pair) => (
                      <tr
                        className={TR_HOVER}
                        key={`${pair.ingredientA}-${pair.ingredientB}-${pair.severity}`}
                      >
                        <td className={`${TD} font-semibold text-text-primary`}>
                          {pair.ingredientA} + {pair.ingredientB}
                        </td>
                        <td className={TD}>
                          <SeverityBadge severity={pair.severity} />
                        </td>
                        <td className={`${TD} text-right font-bold text-text-primary`}>
                          {formatIntegerVi(pair.count)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <Pagination
                currentPage={safePairPage}
                totalPages={totalPairPages}
                totalItems={topPairs.length}
                pageSize={pairPageSize}
                onPageChange={setPairPage}
                onPageSizeChange={(size) => {
                  setPairPageSize(size)
                  setPairPage(1)
                }}
                pageSizeOptions={[5, 10, 20]}
                itemLabel="cặp tương tác"
              />
            </ReportPanel>

            <ReportPanel
              title="Tuân thủ theo bác sĩ"
              subtitle="Tỷ lệ bác sĩ thực hiện kiểm tra an toàn thuốc trước khi khóa đơn"
            >
              <table className="w-full min-w-[600px]">
                <thead>
                  <tr className="bg-subsurface">
                    <th className={TH}>Bác sĩ</th>
                    <th className={`${TH} text-right`}>Đơn khóa</th>
                    <th className={`${TH} text-right`}>Thiếu kiểm tra</th>
                    <th className={`${TH} text-right`}>Ghi đè</th>
                    <th className={`${TH} text-right`}>Tuân thủ</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedDoctors.length === 0 ? (
                    <tr>
                      <td
                        className="px-5 py-8 text-center text-sm text-text-muted"
                        colSpan={5}
                      >
                        Chưa có dữ liệu bác sĩ.
                      </td>
                    </tr>
                  ) : (
                    pagedDoctors.map((doc) => (
                      <tr className={TR_HOVER} key={doc.doctorId}>
                        <td className={TD}>
                          <div className="font-semibold text-text-primary">
                            {doc.doctorName}
                          </div>
                          <div className="font-mono text-xs text-text-muted">
                            {doc.doctorId}
                          </div>
                        </td>
                        <td className={`${TD} text-right`}>
                          {formatIntegerVi(doc.lockedPrescriptions)}
                        </td>
                        <td className={`${TD} text-right`}>
                          {formatIntegerVi(doc.missingCheckCount)}
                        </td>
                        <td className={`${TD} text-right`}>
                          {formatIntegerVi(doc.overrideCount)}
                          {doc.overridesWithoutReason > 0
                            ? ` (${formatIntegerVi(doc.overridesWithoutReason)} thiếu lý do)`
                            : ""}
                        </td>
                        <td className={`${TD} text-right font-bold text-text-primary`}>
                          {formatPercentVi(doc.complianceRate)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <Pagination
                currentPage={safeDoctorPage}
                totalPages={totalDoctorPages}
                totalItems={doctors.length}
                pageSize={doctorPageSize}
                onPageChange={setDoctorPage}
                onPageSizeChange={(size) => {
                  setDoctorPageSize(size)
                  setDoctorPage(1)
                }}
                pageSizeOptions={[5, 10, 20]}
                itemLabel="bác sĩ"
              />
            </ReportPanel>
          </div>

          <ReportPanel
            title="Ca ghi đè cảnh báo"
            subtitle={
              report.overrideCount > overrides.length
                ? `Hiển thị ${formatIntegerVi(overrides.length)}/${formatIntegerVi(report.overrideCount)} ca mới nhất (giới hạn ${MEDICATION_SAFETY_MAX_CASE_LIST} bản ghi)`
                : undefined
            }
          >
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="bg-subsurface">
                  <th className={TH}>Mã đơn</th>
                  <th className={TH}>Bác sĩ</th>
                  <th className={TH}>Mức độ</th>
                  <th className={TH}>Lý do lâm sàng</th>
                  <th className={TH}>Thời điểm kê</th>
                </tr>
              </thead>
              <tbody>
                {pagedOverrides.length === 0 ? (
                  <tr>
                    <td
                      className="px-5 py-8 text-center text-sm text-text-muted"
                      colSpan={5}
                    >
                      Không có ca ghi đè cảnh báo nào.
                    </td>
                  </tr>
                ) : (
                  pagedOverrides.map((item) => (
                    <tr className={TR_HOVER} key={item.prescriptionCode}>
                      <td className={`${TD} font-mono font-semibold text-brand-deep`}>
                        {item.prescriptionCode}
                      </td>
                      <td className={TD}>
                        {item.doctorName} ({item.doctorId})
                      </td>
                      <td className={TD}>
                        <SeverityBadge severity={item.severity} />
                      </td>
                      <td className={TD}>
                        {item.justification?.trim() ? (
                          item.justification
                        ) : (
                          <span className="font-semibold text-critical">
                            Thiếu lý do lâm sàng
                          </span>
                        )}
                      </td>
                      <td className={TD}>
                        {formatAuditTimestamp(item.prescribedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pagination
              currentPage={safeOverridePage}
              totalPages={totalOverridePages}
              totalItems={overrides.length}
              pageSize={overridePageSize}
              onPageChange={setOverridePage}
              onPageSizeChange={(size) => {
                setOverridePageSize(size)
                setOverridePage(1)
              }}
              pageSizeOptions={[5, 10, 20]}
              itemLabel="ca ghi đè"
            />
          </ReportPanel>

          <ReportPanel
            title="Đơn thiếu kiểm tra an toàn"
            subtitle={
              report.missingCheckCount > missingChecks.length
                ? `Hiển thị ${formatIntegerVi(missingChecks.length)}/${formatIntegerVi(report.missingCheckCount)} đơn mới nhất (giới hạn ${MEDICATION_SAFETY_MAX_CASE_LIST} bản ghi)`
                : undefined
            }
          >
            <table className="w-full min-w-[640px]">
              <thead>
                <tr className="bg-subsurface">
                  <th className={TH}>Mã đơn</th>
                  <th className={TH}>Bác sĩ</th>
                  <th className={TH}>Thời điểm kê</th>
                </tr>
              </thead>
              <tbody>
                {pagedMissing.length === 0 ? (
                  <tr>
                    <td
                      className="px-5 py-8 text-center text-sm text-text-muted"
                      colSpan={3}
                    >
                      Không có đơn thuốc nào thiếu kiểm tra an toàn.
                    </td>
                  </tr>
                ) : (
                  pagedMissing.map((item) => (
                    <tr className={TR_HOVER} key={item.prescriptionCode}>
                      <td className={`${TD} font-mono font-semibold text-critical`}>
                        {item.prescriptionCode}
                      </td>
                      <td className={TD}>
                        {item.doctorName} ({item.doctorId})
                      </td>
                      <td className={TD}>
                        {formatAuditTimestamp(item.prescribedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pagination
              currentPage={safeMissingPage}
              totalPages={totalMissingPages}
              totalItems={missingChecks.length}
              pageSize={missingPageSize}
              onPageChange={setMissingPage}
              onPageSizeChange={(size) => {
                setMissingPageSize(size)
                setMissingPage(1)
              }}
              pageSizeOptions={[5, 10, 20]}
              itemLabel="đơn thiếu kiểm tra"
            />
          </ReportPanel>
        </div>
      )}
    </div>
  )
}
