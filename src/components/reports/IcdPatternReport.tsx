import { useEffect, useMemo, useState, type FormEvent } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { Notice } from "@/components/ui/Notice"
import Pagination from "@/components/ui/Pagination"
import { useReportExport, type ReportExportCallback } from "@/hooks/useReportExport"
import { ICD_TOP_OPTIONS, isAbortError, reportService } from "@/services"
import type {
  IcdFrequencyQuery,
  IcdFrequencyReportResponse,
  ReportAgeGroup,
  ReportGender,
} from "@/types/analytics"
import {
  AGE_GROUP_OPTIONS,
  formatIntegerVi,
  formatPercentVi,
  formatReportError,
  GENDER_OPTIONS,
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

const BAR_COLORS = [
  "bg-brand-primary",
  "bg-cta",
  "bg-sptt-yellow-border",
  "bg-bed-occupied-border",
  "bg-cpoe-moderate-border",
  "bg-brand-secondary",
] as const

export default function IcdPatternReport({
  onExported,
  onExportError,
}: {
  onExported: ReportExportCallback
  onExportError: (message: string) => void
}) {
  const initialRange = useMemo(() => getDefaultReportDateRange(30), [])
  const [from, setFrom] = useState(initialRange.from)
  const [to, setTo] = useState(initialRange.to)
  const [gender, setGender] = useState<ReportGender | "">("")
  const [ageGroup, setAgeGroup] = useState<ReportAgeGroup | "">("")
  const [top, setTop] = useState<10 | 50>(10)
  const [applied, setApplied] = useState<IcdFrequencyQuery>(() => ({
    from: initialRange.from,
    to: initialRange.to,
    gender: "",
    ageGroup: "",
    top: 10,
  }))
  const [validationError, setValidationError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const requestKey = `${applied.from}|${applied.to}|${applied.gender ?? ""}|${applied.ageGroup ?? ""}|${applied.top ?? 10}|${reloadNonce}`
  const [fetchState, setFetchState] = useState<{
    settledKey: string
    report: IcdFrequencyReportResponse | null
    error: string | null
  }>({ settledKey: "", report: null, error: null })

  const loading = fetchState.settledKey !== requestKey
  const report = loading ? null : fetchState.report
  const fetchError = loading ? null : fetchState.error

  const [icdPage, setIcdPage] = useState(1)
  const [icdPageSize, setIcdPageSize] = useState(10)

  const { exportingFormat, exportWith } = useReportExport(
    "UC-REPORT-02",
    onExported,
    onExportError,
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    reportService
      .getIcdFrequency(applied, { signal: controller.signal })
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
    setIcdPage(1)
    const next: IcdFrequencyQuery = {
      from: from.trim(),
      to: to.trim(),
      gender,
      ageGroup,
      top,
    }
    if (
      next.from === applied.from &&
      next.to === applied.to &&
      next.gender === applied.gender &&
      next.ageGroup === applied.ageGroup &&
      next.top === applied.top
    ) {
      setReloadNonce((n) => n + 1)
    } else {
      setApplied(next)
    }
  }

  const items = useMemo(() => report?.items ?? [], [report?.items])
  const totalIcdPages = Math.max(1, Math.ceil(items.length / icdPageSize))
  const paginatedRows = useMemo(() => {
    const safePage = Math.min(icdPage, totalIcdPages)
    return items.slice((safePage - 1) * icdPageSize, safePage * icdPageSize)
  }, [items, icdPage, icdPageSize, totalIcdPages])

  const topLead = items[0]
  const maxCaseCount = Math.max(1, ...items.slice(0, 10).map((i) => i.caseCount))
  const today = getHospitalTodayIso()
  const inputClass = validationError ? FILTER_CONTROL_ERROR : FILTER_CONTROL
  const canExport =
    !loading && !fetchError && !validationError && Boolean(report && !report.empty)

  return (
    <div>
      <ReportHeading
        title="Báo cáo Mô hình bệnh tật ICD-10"
        description="Phân tích cơ cấu chẩn đoán xác định theo mã bệnh ICD-10 trong kỳ báo cáo."
        onExport={(format) =>
          void exportWith(
            {
              from: applied.from,
              to: applied.to,
              gender: applied.gender || undefined,
              ageGroup: applied.ageGroup || undefined,
              top: applied.top,
            },
            format,
          )
        }
        exportingFormat={exportingFormat}
        exportDisabled={!canExport}
      />

      <ReportFilterBar>
        <form onSubmit={submitFilters}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
            <div>
              <FieldLabel htmlFor="rpt03-from">Từ ngày</FieldLabel>
              <input
                id="rpt03-from"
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
              <FieldLabel htmlFor="rpt03-to">Đến ngày</FieldLabel>
              <input
                id="rpt03-to"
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
            <div>
              <FieldLabel htmlFor="rpt03-gender">Giới tính</FieldLabel>
              <select
                id="rpt03-gender"
                value={gender}
                onChange={(event) =>
                  setGender(event.target.value as ReportGender | "")
                }
                className={FILTER_CONTROL}
              >
                <option value="">Tất cả</option>
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="rpt03-age-group">Nhóm tuổi</FieldLabel>
              <select
                id="rpt03-age-group"
                value={ageGroup}
                onChange={(event) =>
                  setAgeGroup(event.target.value as ReportAgeGroup | "")
                }
                className={FILTER_CONTROL}
              >
                <option value="">Tất cả</option>
                {AGE_GROUP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="rpt03-top">Số lượng hiển thị</FieldLabel>
              <select
                id="rpt03-top"
                value={top}
                onChange={(event) =>
                  setTop(Number(event.target.value) === 50 ? 50 : 10)
                }
                className={FILTER_CONTROL}
              >
                {ICD_TOP_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    Top {opt}
                  </option>
                ))}
              </select>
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
              "Chỉ thống kê các lượt khám có mã chẩn đoán ICD-10 hợp lệ theo danh mục chuẩn."}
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
      ) : !report ? (
        <EmptyReport message="Không có dữ liệu chẩn đoán ICD-10 hợp lệ trong khoảng thời gian và bộ lọc đã chọn." />
      ) : (
        <div className="space-y-6">
          {report.unmappedCases > 0 && (
            <Notice tone="warning">
              Phát hiện <strong>{formatIntegerVi(report.unmappedCases)}</strong>{" "}
              ca chẩn đoán chưa ánh xạ được mã ICD-10 chuẩn (đã loại khỏi bảng
              xếp hạng và ghi cảnh báo kiểm toán hệ thống).
            </Notice>
          )}

          {report.empty ? (
            <EmptyReport message="Không có dữ liệu chẩn đoán ICD-10 hợp lệ trong khoảng thời gian và bộ lọc đã chọn." />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <ReportKpi
                  label="Ca có mã ICD-10 hợp lệ"
                  value={formatIntegerVi(report.validCases)}
                  tone="green"
                />
                <ReportKpi
                  label="Ca chưa ánh xạ mã ICD-10"
                  value={formatIntegerVi(report.unmappedCases)}
                  tone={report.unmappedCases > 0 ? "amber" : "default"}
                />
                <ReportKpi
                  label="Chẩn đoán phổ biến nhất"
                  value={topLead ? topLead.icd10Code : "—"}
                  tone="blue"
                  note={
                    topLead
                      ? `${topLead.diseaseNameVi} · ${formatIntegerVi(topLead.caseCount)} ca (${formatPercentVi(topLead.percentage)})`
                      : undefined
                  }
                />
              </div>

              <BarList
                title="Các mã ICD-10 phổ biến nhất"
                subtitle={`Hiển thị tối đa ${Math.min(10, items.length)} mã dẫn đầu trong kỳ`}
                rows={items.slice(0, 10).map((item, index) => ({
                  label: `${item.icd10Code} · ${item.diseaseNameVi} (${formatIntegerVi(item.caseCount)})`,
                  value: formatPercentVi(item.percentage),
                  percent: (item.caseCount / maxCaseCount) * 100,
                  color: BAR_COLORS[index % BAR_COLORS.length],
                }))}
              />

              <ReportPanel
                title={`Bảng xếp hạng Top ${report.top} chẩn đoán ICD-10`}
                subtitle="Sắp xếp theo số ca giảm dần"
              >
                <table className="w-full min-w-[720px]">
                  <thead>
                    <tr className="bg-subsurface">
                      <th className={TH}>Hạng</th>
                      <th className={TH}>Mã ICD-10</th>
                      <th className={TH}>Tên bệnh</th>
                      <th className={`${TH} text-right`}>Số ca</th>
                      <th className={`${TH} text-right`}>Tỷ lệ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRows.map((row) => (
                      <tr className={TR_HOVER} key={`${row.rank}-${row.icd10Code}`}>
                        <td className={TD}>#{row.rank}</td>
                        <td className={TD}>
                          <strong className="text-brand-deep">
                            {row.icd10Code}
                          </strong>
                        </td>
                        <td className={`${TD} font-semibold text-text-primary`}>
                          {row.diseaseNameVi}
                        </td>
                        <td className={`${TD} text-right font-bold text-text-primary`}>
                          {formatIntegerVi(row.caseCount)}
                        </td>
                        <td className={`${TD} text-right`}>
                          {formatPercentVi(row.percentage)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pagination
                  currentPage={Math.min(icdPage, totalIcdPages)}
                  totalPages={totalIcdPages}
                  totalItems={items.length}
                  pageSize={icdPageSize}
                  onPageChange={setIcdPage}
                  onPageSizeChange={(size) => {
                    setIcdPageSize(size)
                    setIcdPage(1)
                  }}
                  pageSizeOptions={[5, 10, 20, 50]}
                  itemLabel="chẩn đoán"
                />
              </ReportPanel>
            </>
          )}
        </div>
      )}
    </div>
  )
}
