import { useEffect, useState } from "react"
import Button from "@/components/ui/Button"
import FieldLabel from "@/components/ui/FieldLabel"
import NamedIcon from "@/components/ui/NamedIcon"
import { Notice } from "@/components/ui/Notice"
import Pagination from "@/components/ui/Pagination"
import { useReportExport, type ReportExportCallback } from "@/hooks/useReportExport"
import {
  ALL_DEPARTMENTS_SCOPE,
  BED_HISTORY_DEFAULT_PAGE_SIZE,
  isAbortError,
  reportService,
} from "@/services"
import type {
  BedCapacityReportResponse,
  BedUsageItem,
} from "@/types/analytics"
import type { PaginationMeta } from "@/types/common"
import { getDepartmentName } from "@/utils/departments"
import {
  formatAuditTimestamp,
  formatBedReleaseReason,
  formatDaysVi,
  formatIntegerVi,
  formatPercentVi,
  formatReportError,
} from "@/utils/reports"
import {
  BarList,
  EmptyReport,
  FILTER_CONTROL,
  ReportFilterBar,
  ReportHeading,
  ReportKpi,
  ReportLoadingState,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "./ReportParts"

interface DepartmentOption {
  code: string
  name: string
}

const FALLBACK_INPATIENT_DEPARTMENTS: readonly DepartmentOption[] = [
  { code: "DEP_INPATIENT", name: getDepartmentName("DEP_INPATIENT") },
]

function resolveDepartmentLabel(code: string, name?: string | null): string {
  const trimmed = name?.trim()
  return trimmed || getDepartmentName(code)
}

const DEPT_COLORS = [
  "bg-brand-primary",
  "bg-cta",
  "bg-sptt-yellow-border",
  "bg-bed-occupied-border",
] as const

export default function BedCapacityReport({
  onExported,
  onExportError,
}: {
  onExported: ReportExportCallback
  onExportError: (message: string) => void
}) {
  const [department, setDepartment] = useState<string>(ALL_DEPARTMENTS_SCOPE)
  const [appliedDepartment, setAppliedDepartment] = useState<string>(
    ALL_DEPARTMENTS_SCOPE,
  )
  const [departmentOptions, setDepartmentOptions] = useState<
    readonly DepartmentOption[]
  >(FALLBACK_INPATIENT_DEPARTMENTS)
  const [reloadNonce, setReloadNonce] = useState(0)

  const summaryKey = `${appliedDepartment}|${reloadNonce}`
  const [summaryState, setSummaryState] = useState<{
    settledKey: string
    report: BedCapacityReportResponse | null
    error: string | null
  }>({ settledKey: "", report: null, error: null })

  const summaryLoading = summaryState.settledKey !== summaryKey
  const report = summaryLoading ? null : summaryState.report
  const summaryError = summaryLoading ? null : summaryState.error

  const [stayPage, setStayPage] = useState(1)
  const [stayPageSize, setStayPageSize] = useState(BED_HISTORY_DEFAULT_PAGE_SIZE)
  const historyKey = `${appliedDepartment}|${stayPage}|${stayPageSize}|${reloadNonce}`
  const [historyState, setHistoryState] = useState<{
    settledKey: string
    items: BedUsageItem[]
    pagination: PaginationMeta
    error: string | null
  }>({
    settledKey: "",
    items: [],
    pagination: {
      page: 0,
      size: BED_HISTORY_DEFAULT_PAGE_SIZE,
      totalElements: 0,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    },
    error: null,
  })

  const historyLoading = historyState.settledKey !== historyKey
  const historyItems = historyLoading ? [] : historyState.items
  const historyPagination = historyState.pagination
  const historyError = historyLoading ? null : historyState.error

  const { exportingFormat, exportWith } = useReportExport(
    "UC-REPORT-01B",
    onExported,
    onExportError,
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    reportService
      .getBedCapacity(appliedDepartment, { signal: controller.signal })
      .then((res) => {
        if (!active) return
        setSummaryState({ settledKey: summaryKey, report: res, error: null })
        if (
          appliedDepartment === ALL_DEPARTMENTS_SCOPE &&
          res.departments.length > 0
        ) {
          setDepartmentOptions(
            res.departments.map((dept) => ({
              code: dept.departmentCode,
              name: resolveDepartmentLabel(
                dept.departmentCode,
                dept.departmentName,
              ),
            })),
          )
        }
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return
        setSummaryState({
          settledKey: summaryKey,
          report: null,
          error: formatReportError(err),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [appliedDepartment, summaryKey])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    reportService
      .getBedUsageHistory(
        {
          department: appliedDepartment,
          page: stayPage - 1,
          size: stayPageSize,
        },
        { signal: controller.signal },
      )
      .then((res) => {
        if (!active) return
        setHistoryState({
          settledKey: historyKey,
          items: res.items,
          pagination: res.pagination,
          error: null,
        })
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return
        setHistoryState((prev) => ({
          settledKey: historyKey,
          items: [],
          pagination: prev.pagination,
          error: formatReportError(err),
        }))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [appliedDepartment, stayPage, stayPageSize, historyKey])

  const applyFilter = () => {
    setStayPage(1)
    if (department === appliedDepartment) {
      setReloadNonce((n) => n + 1)
    } else {
      setAppliedDepartment(department)
    }
  }

  const canExport =
    !summaryLoading && !summaryError && Boolean(report && !report.empty)
  const counts = report?.statusCounts ?? {
    available: 0,
    occupied: 0,
    pendingDisinfection: 0,
    maintenance: 0,
  }

  return (
    <div>
      <ReportHeading
        title="Báo cáo Giường bệnh & Công suất"
        description="Đánh giá tình trạng sử dụng, hiệu suất luân chuyển và công suất giường theo khoa điều trị nội trú."
        onExport={(format) =>
          void exportWith({ department: appliedDepartment }, format)
        }
        exportingFormat={exportingFormat}
        exportDisabled={!canExport}
      />

      <ReportFilterBar>
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-64">
              <FieldLabel htmlFor="rpt02-department">Khoa điều trị</FieldLabel>
              <select
                id="rpt02-department"
                value={department}
                onChange={(event) => setDepartment(event.target.value)}
                className={FILTER_CONTROL}
              >
                <option value={ALL_DEPARTMENTS_SCOPE}>
                  Tất cả khoa nội trú
                </option>
                {departmentOptions.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="report"
              disabled={summaryLoading}
              onClick={applyFilter}
            >
              Tạo báo cáo
            </Button>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-subsurface px-3 py-2 text-xs font-semibold text-text-secondary">
            <NamedIcon name="calendar" className="size-4 text-text-muted" />
            Thời điểm thống kê:{" "}
            {report ? formatAuditTimestamp(report.snapshotAt) : "—"}
          </div>
        </div>
      </ReportFilterBar>

      {summaryLoading ? (
        <ReportLoadingState />
      ) : summaryError ? (
        <Notice tone="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{summaryError}</span>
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
          message="Chưa cấu hình giường bệnh cho khoa đã chọn."
          icon="bed"
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <ReportKpi
              label="Tổng số giường"
              value={formatIntegerVi(report.totalBeds)}
            />
            <ReportKpi
              label="Trống"
              value={formatIntegerVi(counts.available)}
              tone="green"
            />
            <ReportKpi
              label="Đang sử dụng"
              value={formatIntegerVi(counts.occupied)}
              tone="blue"
            />
            <ReportKpi
              label="Chờ khử khuẩn"
              value={formatIntegerVi(counts.pendingDisinfection)}
              tone="amber"
            />
            <ReportKpi
              label="Bảo trì"
              value={formatIntegerVi(counts.maintenance)}
              tone="gray"
            />
            <ReportKpi
              label="Tỷ lệ lấp đầy"
              value={formatPercentVi(report.occupancyRate)}
              tone="green"
              note={
                report.occupancyRate === null
                  ? "Không có giường khả dụng để tính."
                  : undefined
              }
            />
            <ReportKpi
              label="Thời gian nằm viện TB (ALOS)"
              value={formatDaysVi(report.averageStayDays)}
              tone="blue"
              note={
                report.averageStayDays === null
                  ? "Chưa có lượt nằm viện hợp lệ."
                  : `Tính trên ${formatIntegerVi(report.stayRecords)} hồ sơ.`
              }
            />
          </div>

          <BarList
            title="Tỷ lệ lấp đầy theo khoa"
            subtitle="Tại thời điểm thống kê"
            badge="Mục tiêu ≤ 85%"
            rows={report.departments.map((item, idx) => ({
              label: `${resolveDepartmentLabel(item.departmentCode, item.departmentName)} (${formatIntegerVi(item.statusCounts.occupied)}/${formatIntegerVi(item.totalBeds)})`,
              value: formatPercentVi(item.occupancyRate),
              percent: item.occupancyRate ?? 0,
              color: DEPT_COLORS[idx % DEPT_COLORS.length],
            }))}
          />

          <ReportPanel
            title="Lịch sử sử dụng giường"
            subtitle="Các lượt nhận và kết thúc sử dụng giường, mới nhất trước"
          >
            {historyError ? (
              <div className="p-5">
                <Notice tone="error">{historyError}</Notice>
              </div>
            ) : (
              <>
                <table className="w-full min-w-[980px]">
                  <thead>
                    <tr className="bg-subsurface">
                      {[
                        "Mã giường",
                        "Phòng",
                        "Mã bệnh án",
                        "Mã bệnh nhân",
                        "Khoa",
                        "Thời gian nhận giường",
                        "Thời gian trả giường",
                        "Lý do kết thúc",
                      ].map((label) => (
                        <th className={TH} key={label}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {historyLoading ? (
                      <tr>
                        <td
                          className="px-5 py-8 text-center text-sm text-text-muted"
                          colSpan={8}
                        >
                          Đang tải lịch sử sử dụng giường...
                        </td>
                      </tr>
                    ) : historyItems.length === 0 ? (
                      <tr>
                        <td
                          className="px-5 py-8 text-center text-sm text-text-muted"
                          colSpan={8}
                        >
                          Chưa có lượt sử dụng giường nào.
                        </td>
                      </tr>
                    ) : (
                      historyItems.map((item) => (
                        <tr className={TR_HOVER} key={item.historyId}>
                          <td className={TD}>
                            <strong className="text-text-primary">
                              {item.bedId}
                            </strong>
                          </td>
                          <td className={TD}>{item.roomNumber}</td>
                          <td className={TD}>{item.inpatientId}</td>
                          <td className={TD}>
                            <strong className="text-brand-deep">
                              {item.patientId}
                            </strong>
                          </td>
                          <td className={TD}>
                            {departmentOptions.find(
                              (opt) => opt.code === item.departmentCode,
                            )?.name ?? getDepartmentName(item.departmentCode)}
                          </td>
                          <td className={TD}>
                            {formatAuditTimestamp(item.startTime)}
                          </td>
                          <td className={TD}>
                            {item.endTime ? (
                              formatAuditTimestamp(item.endTime)
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-info/25 bg-info-bg px-2.5 py-0.5 text-xs font-bold text-info">
                                <span className="size-1.5 rounded-full bg-info" />
                                Đang sử dụng
                              </span>
                            )}
                          </td>
                          <td className={TD}>
                            {formatBedReleaseReason(item.releaseReason)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <Pagination
                  currentPage={historyPagination.page + 1}
                  totalPages={Math.max(1, historyPagination.totalPages)}
                  totalItems={historyPagination.totalElements}
                  pageSize={historyPagination.size}
                  onPageChange={(nextPage) => setStayPage(nextPage)}
                  onPageSizeChange={(size) => {
                    setStayPageSize(size)
                    setStayPage(1)
                  }}
                  pageSizeOptions={[10, 20, 50]}
                  itemLabel="lượt sử dụng"
                />
              </>
            )}
          </ReportPanel>
        </div>
      )}
    </div>
  )
}
