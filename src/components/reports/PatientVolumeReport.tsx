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

function shiftMonthIso(ym: string, deltaMonths: number): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym
  const [y, m] = ym.split("-").map(Number)
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
}

function endOfMonthIso(ym: string, todayIso: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ""
  const [y, m] = ym.split("-").map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const candidate = `${ym}-${String(lastDay).padStart(2, "0")}`
  return candidate > todayIso ? todayIso : candidate
}

function resolvePeriodBounds(
  mode: PatientVolumeQuery["mode"],
  fromMonth: string,
  toMonth: string,
  fromYear: number,
  toYear: number,
  todayIso: string,
): { from: string; to: string } {
  if (mode === "YEAR") {
    const start = `${fromYear}-01-01`
    const rawEnd = `${toYear}-12-31`
    return {
      from: start,
      to: rawEnd > todayIso ? todayIso : rawEnd,
    }
  }
  if (!/^\d{4}-\d{2}$/.test(fromMonth) || !/^\d{4}-\d{2}$/.test(toMonth)) {
    return { from: "", to: "" }
  }
  return {
    from: `${fromMonth}-01`,
    to: endOfMonthIso(toMonth, todayIso),
  }
}

export default function PatientVolumeReport({
  onExported,
  onExportError,
}: {
  onExported: ReportExportCallback
  onExportError: (message: string) => void
}) {
  const today = useMemo(() => getHospitalTodayIso(), [])
  const currentMonth = today.slice(0, 7)
  const currentYear = Number(today.slice(0, 4))
  const defaultFromMonth = useMemo(
    () => shiftMonthIso(currentMonth, -5),
    [currentMonth],
  )
  const yearOptions = useMemo(
    () => Array.from({ length: 6 }, (_, idx) => currentYear - idx),
    [currentYear],
  )

  const [mode, setMode] = useState<PatientVolumeQuery["mode"]>("MONTH")
  const [fromMonth, setFromMonth] = useState(defaultFromMonth)
  const [toMonth, setToMonth] = useState(currentMonth)
  const [fromYear, setFromYear] = useState(currentYear - 2)
  const [toYear, setToYear] = useState(currentYear)
  const [applied, setApplied] = useState<PatientVolumeQuery>(() => ({
    ...resolvePeriodBounds(
      "MONTH",
      defaultFromMonth,
      currentMonth,
      currentYear - 2,
      currentYear,
      today,
    ),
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

  const applyPeriodSelection = (
    nextMode: PatientVolumeQuery["mode"],
    nextFromMonth: string,
    nextToMonth: string,
    nextFromYear: number,
    nextToYear: number,
  ) => {
    if (nextMode === "MONTH" && (!nextFromMonth || !nextToMonth)) {
      setValidationError("Vui lòng chọn đầy đủ tháng bắt đầu và tháng kết thúc.")
      return
    }
    if (nextMode === "MONTH" && nextFromMonth > nextToMonth) {
      setValidationError("Tháng bắt đầu phải nhỏ hơn hoặc bằng tháng kết thúc.")
      return
    }
    if (nextMode === "YEAR" && nextFromYear > nextToYear) {
      setValidationError("Năm bắt đầu phải nhỏ hơn hoặc bằng năm kết thúc.")
      return
    }
    const bounds = resolvePeriodBounds(
      nextMode,
      nextFromMonth,
      nextToMonth,
      nextFromYear,
      nextToYear,
      today,
    )
    const error = validateReportDateRange(bounds.from, bounds.to)
    if (error) {
      setValidationError(error)
      return
    }
    setValidationError(null)
    setPeriodPage(1)
    setApplied({ ...bounds, mode: nextMode })
  }

  const handleModeChange = (nextMode: PatientVolumeQuery["mode"]) => {
    setMode(nextMode)
    applyPeriodSelection(nextMode, fromMonth, toMonth, fromYear, toYear)
  }

  const submitFilters = (event?: FormEvent) => {
    event?.preventDefault()
    applyPeriodSelection(mode, fromMonth, toMonth, fromYear, toYear)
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

  const inputClass = validationError ? FILTER_CONTROL_ERROR : FILTER_CONTROL
  const canExport =
    !loading && !fetchError && !validationError && Boolean(report && !report.empty)

  return (
    <div>
      <ReportHeading
        title="Lượng bệnh nhân"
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
                    onClick={() => handleModeChange(item)}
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
              {mode === "MONTH" ? (
                <>
                  <div>
                    <FieldLabel htmlFor="rpt01-from">Từ tháng</FieldLabel>
                    <input
                      id="rpt01-from"
                      type="month"
                      max={currentMonth}
                      value={fromMonth}
                      onChange={(event) => {
                        const next = event.target.value
                        setFromMonth(next)
                        applyPeriodSelection(mode, next, toMonth, fromYear, toYear)
                      }}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="rpt01-to">Đến tháng</FieldLabel>
                    <input
                      id="rpt01-to"
                      type="month"
                      max={currentMonth}
                      value={toMonth}
                      onChange={(event) => {
                        const next = event.target.value
                        setToMonth(next)
                        applyPeriodSelection(mode, fromMonth, next, fromYear, toYear)
                      }}
                      className={inputClass}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <FieldLabel htmlFor="rpt01-from">Từ năm</FieldLabel>
                    <select
                      id="rpt01-from"
                      value={fromYear}
                      onChange={(event) => {
                        const next = Number(event.target.value)
                        setFromYear(next)
                        applyPeriodSelection(mode, fromMonth, toMonth, next, toYear)
                      }}
                      className={inputClass}
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          Năm {y}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="rpt01-to">Đến năm</FieldLabel>
                    <select
                      id="rpt01-to"
                      value={toYear}
                      onChange={(event) => {
                        const next = Number(event.target.value)
                        setToYear(next)
                        applyPeriodSelection(mode, fromMonth, toMonth, fromYear, next)
                      }}
                      className={inputClass}
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          Năm {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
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
              (mode === "MONTH"
                ? `Phạm vi tính toán: ${applied.from} đến ${applied.to} (tự động quy đổi theo tháng, không vượt quá hôm nay).`
                : `Phạm vi tính toán: ${applied.from} đến ${applied.to} (tự động quy đổi theo năm, không vượt quá hôm nay).`)}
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
              label="Bệnh nhân"
              value={formatIntegerVi(report.uniquePatients)}
              tone="green"
              note="Không tính trùng trong kỳ"
            />
            <ReportKpi
              label="Khám ngoại trú"
              value={formatIntegerVi(report.outpatientVisits)}
              tone="blue"
            />
            <ReportKpi
              label="Nhập viện"
              value={formatIntegerVi(report.inpatientAdmissions)}
              tone="amber"
            />
            <ReportKpi
              label="Cho về kê đơn"
              value={formatIntegerVi(outcomeMap.get("OUTPATIENT_COMPLETED") ?? 0)}
              tone="green"
              note={`Nhập viện: ${formatIntegerVi(outcomeMap.get("INPATIENT_ADMISSION") ?? 0)} · Chuyển viện: ${formatIntegerVi(outcomeMap.get("TRANSFER_OUT") ?? 0)}`}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <BarList
              title="Nhóm tuổi"
              rows={ageRows}
            />
            <OutcomeChart segments={outcomeSegments} total={totalOutcomes} />
          </div>

          <BarList
            title="Giới tính"
            rows={genderRows}
          />

          <ReportPanel title="Tiếp nhận theo kỳ">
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
