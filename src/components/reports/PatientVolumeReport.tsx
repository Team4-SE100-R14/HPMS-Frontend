import { useEffect, useMemo, useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { Notice } from "@/components/ui/Notice"
import Pagination from "@/components/ui/Pagination"
import { useReportExport, type ReportExportCallback } from "@/hooks/useReportExport"
import { isAbortError, reportService } from "@/services"
import type {
  EncounterOutcomeCode,
  PatientVolumeQuery,
  PatientVolumeReportResponse,
  ReportAgeGroup,
  ReportGender,
} from "@/types/analytics"
import {
  AGE_GROUP_LABELS,
  formatIntegerVi,
  formatReportError,
  GENDER_LABELS,
  getDefaultReportDateRange,
  getHospitalTodayIso,
  OUTCOME_META,
  validateReportDateRange,
} from "@/utils/reports"
import {
  BarList,
  EmptyReport,
  FILTER_CONTROL,
  FILTER_CONTROL_ERROR,
  OutcomeChart,
  ReportFilterBar,
  ReportHeading,
  ReportKpi,
  ReportLoadingState,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "./ReportParts"

const AGE_COLORS = [
  "bg-brand-primary",
  "bg-cta",
  "bg-sptt-yellow-border",
  "bg-bed-occupied-border",
] as const

const GENDER_COLORS: Readonly<Record<ReportGender, string>> = {
  MALE: "bg-brand-primary",
  FEMALE: "bg-bed-occupied-border",
  OTHER: "bg-sptt-yellow-border",
}

export default function PatientVolumeReport({
  onExported,
  onExportError,
}: {
  onExported: ReportExportCallback
  onExportError: (message: string) => void
}) {
  const initialRange = useMemo(() => getDefaultReportDateRange(30), [])
  const [mode, setMode] = useState<PatientVolumeQuery["mode"]>("MONTH")
  const [from, setFrom] = useState(initialRange.from)
  const [to, setTo] = useState(initialRange.to)
  const [applied, setApplied] = useState<PatientVolumeQuery>(() => ({
    from: initialRange.from,
    to: initialRange.to,
    mode: "MONTH",
  }))
  const [validationError, setValidationError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const requestKey = `${applied.from}|${applied.to}|${applied.mode}|${reloadNonce}`
  const [fetchState, setFetchState] = useState<{
    settledKey: string
    report: PatientVolumeReportResponse | null
    error: string | null
  }>({ settledKey: "", report: null, error: null })

  const loading = fetchState.settledKey !== requestKey
  const report = loading ? null : fetchState.report
  const fetchError = loading ? null : fetchState.error

  const [periodPage, setPeriodPage] = useState(1)
  const [periodPageSize, setPeriodPageSize] = useState(6)

  const { exportingFormat, exportWith } = useReportExport(
    "UC-REPORT-01A",
    onExported,
    onExportError,
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    reportService
      .getPatientVolume(applied, { signal: controller.signal })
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

  const submitFilters = (event?: FormEvent) => {
    event?.preventDefault()
    const error = validateReportDateRange(from, to)
    if (error) {
      setValidationError(error)
      return
    }
    setValidationError(null)
    setPeriodPage(1)
    const next: PatientVolumeQuery = {
      from: from.trim(),
      to: to.trim(),
      mode,
    }
    if (
      next.from === applied.from &&
      next.to === applied.to &&
      next.mode === applied.mode
    ) {
      setReloadNonce((n) => n + 1)
    } else {
      setApplied(next)
    }
  }

  const periods = useMemo(() => report?.periods ?? [], [report?.periods])
  const totalPeriodPages = Math.max(1, Math.ceil(periods.length / periodPageSize))
  const paginatedPeriods = useMemo(() => {
    const safePage = Math.min(periodPage, totalPeriodPages)
    return periods.slice(
      (safePage - 1) * periodPageSize,
      safePage * periodPageSize,
    )
  }, [periods, periodPage, periodPageSize, totalPeriodPages])

  const outcomeMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of report?.outcomes ?? []) {
      map.set(item.label, item.count)
    }
    return map
  }, [report?.outcomes])

  const outcomeSegments = useMemo(() => {
    const ordered: EncounterOutcomeCode[] = [
      "OUTPATIENT_COMPLETED",
      "INPATIENT_ADMISSION",
      "TRANSFER_OUT",
      "UNCLASSIFIED",
    ]
    return ordered.map((key) => ({
      key,
      label: OUTCOME_META[key].label,
      count: outcomeMap.get(key) ?? 0,
      stroke: OUTCOME_META[key].stroke,
      dotClass: OUTCOME_META[key].dotClass,
    }))
  }, [outcomeMap])

  const totalOutcomes = outcomeSegments.reduce((sum, item) => sum + item.count, 0)

  const ageRows = useMemo(() => {
    const items = report?.ageGroups ?? []
    const total = items.reduce((sum, item) => sum + item.count, 0)
    const maxCount = Math.max(1, ...items.map((item) => item.count))
    return items.map((item, idx) => {
      const label =
        AGE_GROUP_LABELS[item.label as ReportAgeGroup] ?? item.label
      const pct = total > 0 ? (item.count / total) * 100 : 0
      return {
        label: `${label} (${formatIntegerVi(item.count)})`,
        value: `${pct.toFixed(1).replace(".", ",")}%`,
        percent: (item.count / maxCount) * 100,
        color: AGE_COLORS[idx % AGE_COLORS.length],
      }
    })
  }, [report?.ageGroups])

  const genderRows = useMemo(() => {
    const items = report?.genders ?? []
    const total = items.reduce((sum, item) => sum + item.count, 0)
    return items.map((item) => {
      const genderKey = item.label as ReportGender
      const label = GENDER_LABELS[genderKey] ?? item.label
      const pct = total > 0 ? (item.count / total) * 100 : 0
      return {
        label: `${label} (${formatIntegerVi(item.count)})`,
        value: `${pct.toFixed(1).replace(".", ",")}%`,
        percent: pct,
        color: GENDER_COLORS[genderKey] ?? "bg-brand-primary",
      }
    })
  }, [report?.genders])

  const today = getHospitalTodayIso()
  const inputClass = validationError ? FILTER_CONTROL_ERROR : FILTER_CONTROL
  const canExport =
    !loading && !fetchError && !validationError && Boolean(report && !report.empty)

  return (
    <div>
      <ReportHeading
        title="Báo cáo Tiếp nhận & Lượng bệnh nhân"
        description="Theo dõi cơ cấu người bệnh, kết luận điều trị và xu hướng tiếp nhận theo kỳ báo cáo."
        onExport={(format) =>
          void exportWith(
            {
              from: applied.from,
              to: applied.to,
              mode: applied.mode,
            },
            format,
          )
        }
        exportingFormat={exportingFormat}
        exportDisabled={!canExport}
      />

      <ReportFilterBar>
        <form onSubmit={submitFilters}>
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end">
            <div>
              <FieldLabel>Chu kỳ tổng hợp</FieldLabel>
              <div className="inline-flex rounded-lg bg-subsurface p-1">
                {(["MONTH", "YEAR"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMode(item)}
                    className={`cursor-pointer rounded-md px-4 py-2 text-xs font-bold transition ${
                      mode === item
                        ? "bg-surface text-brand-deep shadow-clinical-xs"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {item === "MONTH" ? "Theo tháng" : "Theo năm"}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid flex-1 gap-4 sm:grid-cols-2 xl:max-w-xl">
              <div>
                <FieldLabel htmlFor="rpt01-from">Từ ngày</FieldLabel>
                <input
                  id="rpt01-from"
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
                <FieldLabel htmlFor="rpt01-to">Đến ngày</FieldLabel>
                <input
                  id="rpt01-to"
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
            </div>
            <Button type="submit" variant="report" disabled={loading}>
              Tạo báo cáo
            </Button>
          </div>
          <p
            className={`mt-3 flex items-center gap-2 text-xs ${
              validationError
                ? "font-semibold text-critical"
                : "text-text-muted"
            }`}
          >
            {validationError && <NamedIcon name="alert" className="size-4" />}
            {validationError ??
              "Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc và không vượt quá ngày hôm nay (giờ bệnh viện)."}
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
        <EmptyReport
          message="Không tìm thấy hồ sơ tiếp nhận nào trong khoảng thời gian đã chọn."
          icon="user"
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <ReportKpi
              label="Tổng số bệnh nhân (duy nhất)"
              value={formatIntegerVi(report.uniquePatients)}
              tone="green"
              note="Mỗi bệnh nhân chỉ được tính một lần trong kỳ báo cáo."
            />
            <ReportKpi
              label="Lượt khám ngoại trú"
              value={formatIntegerVi(report.outpatientVisits)}
              tone="blue"
            />
            <ReportKpi
              label="Lượt nhập viện nội trú"
              value={formatIntegerVi(report.inpatientAdmissions)}
              tone="amber"
            />
            <ReportKpi
              label="Khám xong, cho về kê đơn"
              value={formatIntegerVi(outcomeMap.get("OUTPATIENT_COMPLETED") ?? 0)}
              tone="green"
              note={`Nhập viện: ${formatIntegerVi(outcomeMap.get("INPATIENT_ADMISSION") ?? 0)} · Chuyển viện: ${formatIntegerVi(outcomeMap.get("TRANSFER_OUT") ?? 0)}`}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <BarList
              title="Phân bổ theo nhóm tuổi"
              subtitle="Số lượng người bệnh duy nhất theo độ tuổi"
              rows={ageRows}
            />
            <OutcomeChart segments={outcomeSegments} total={totalOutcomes} />
          </div>

          <BarList
            title="Phân bổ theo giới tính"
            subtitle="Số lượng người bệnh duy nhất theo giới tính"
            rows={genderRows}
          />

          <ReportPanel
            title="Diễn tiến tiếp nhận theo kỳ"
            subtitle={
              report.mode === "MONTH"
                ? "Tổng hợp theo từng tháng trong khoảng lọc"
                : "Tổng hợp theo từng năm trong khoảng lọc"
            }
          >
            <table className="w-full min-w-[540px]">
              <thead>
                <tr className="bg-subsurface">
                  <th className={TH}>Kỳ báo cáo</th>
                  <th className={`${TH} text-right`}>Bệnh nhân duy nhất</th>
                  <th className={`${TH} text-right`}>Tổng lượt tiếp nhận</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPeriods.length === 0 ? (
                  <tr>
                    <td
                      className="px-5 py-8 text-center text-sm text-text-muted"
                      colSpan={3}
                    >
                      Chưa có dữ liệu theo kỳ.
                    </td>
                  </tr>
                ) : (
                  paginatedPeriods.map((row) => (
                    <tr className={TR_HOVER} key={row.period}>
                      <td className={`${TD} font-semibold text-text-primary`}>
                        {row.period}
                      </td>
                      <td className={`${TD} text-right`}>
                        {formatIntegerVi(row.uniquePatients)}
                      </td>
                      <td className={`${TD} text-right font-bold text-text-primary`}>
                        {formatIntegerVi(row.intakes)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pagination
              currentPage={Math.min(periodPage, totalPeriodPages)}
              totalPages={totalPeriodPages}
              totalItems={periods.length}
              pageSize={periodPageSize}
              onPageChange={setPeriodPage}
              onPageSizeChange={(size) => {
                setPeriodPageSize(size)
                setPeriodPage(1)
              }}
              pageSizeOptions={[6, 12, 24]}
              itemLabel="kỳ"
            />
          </ReportPanel>
        </div>
      )}
    </div>
  )
}
