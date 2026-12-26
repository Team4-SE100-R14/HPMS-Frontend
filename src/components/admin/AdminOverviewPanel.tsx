import { useEffect, useState } from "react"
import {
  ReportKpi,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "@/components/reports/ReportParts"
import Button from "@/components/ui/Button"
import {
  Activity,
  Bed,
  FileText,
  RefreshCw,
  Users,
} from "@/components/ui/Icon"
import { Notice } from "@/components/ui/Notice"
import { LoadingState } from "@/components/ui/Spinner"
import {
  adminAccountService,
  ALL_DEPARTMENTS_SCOPE,
  auditLogService,
  getErrorMessage,
  isAbortError,
  reportService,
} from "@/services"
import { clearApiCache } from "@/services/apiCache"
import type { StaffRole } from "@/types/account"
import type {
  AuditLogItem,
  BedCapacityReportResponse,
  PatientVolumeReportResponse,
} from "@/types/analytics"
import {
  formatAuditTimestamp,
  getAuditActionMeta,
  getHospitalTodayIso,
} from "@/utils/auditLog"
import { getDepartmentName } from "@/utils/departments"
import {
  formatIntegerVi,
  formatPercentVi,
  formatReportError,
} from "@/utils/reports"

export type AdminOverviewTargetTab = "rpt01" | "rpt02" | "accounts" | "audit"

export interface AdminOverviewPanelProps {
  onNavigateTab: (tab: AdminOverviewTargetTab) => void
}

const ROLE_BREAKDOWN_META: ReadonlyArray<{
  role: StaffRole
  label: string
}> = [
  { role: "DOCTOR", label: "Bác sĩ" },
  { role: "NURSE", label: "Điều dưỡng" },
  { role: "PARACLINICAL_TECHNICIAN", label: "KTV Cận lâm sàng" },
  { role: "RECEPTIONIST", label: "Tiếp đón" },
  { role: "ADMIN", label: "Quản trị viên" },
]

interface SliceState<T> {
  settledKey: string
  data: T | null
  error: string | null
}

interface StaffSummaryData {
  activeTotal: number
  lockedTotal: number
  byRole: Record<StaffRole, number>
}

interface AuditTodayData {
  total: number
  items: AuditLogItem[]
}

function getBedBarColor(occupancyRate: number | null): string {
  if (occupancyRate === null) return "bg-border-strong"
  if (occupancyRate >= 95) return "bg-sptt-red-border"
  if (occupancyRate >= 85) return "bg-sptt-yellow-border"
  return "bg-sptt-stable-border"
}

export default function AdminOverviewPanel({
  onNavigateTab,
}: AdminOverviewPanelProps) {
  const [reloadNonce, setReloadNonce] = useState(0)
  const today = getHospitalTodayIso()
  const requestKey = `${today}|${reloadNonce}`

  const [volumeState, setVolumeState] = useState<
    SliceState<PatientVolumeReportResponse>
  >({ settledKey: "", data: null, error: null })
  const [bedState, setBedState] = useState<
    SliceState<BedCapacityReportResponse>
  >({ settledKey: "", data: null, error: null })
  const [staffState, setStaffState] = useState<SliceState<StaffSummaryData>>({
    settledKey: "",
    data: null,
    error: null,
  })
  const [auditState, setAuditState] = useState<SliceState<AuditTodayData>>({
    settledKey: "",
    data: null,
    error: null,
  })

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const loadVolume = async () => {
      try {
        const data = await reportService.getPatientVolume(
          { from: today, to: today, mode: "MONTH" },
          { signal: controller.signal },
        )
        if (!active) return
        setVolumeState({ settledKey: requestKey, data, error: null })
      } catch (err) {
        if (!active || isAbortError(err)) return
        setVolumeState({
          settledKey: requestKey,
          data: null,
          error: formatReportError(err, "Không thể tải số liệu tiếp nhận."),
        })
      }
    }

    const loadBeds = async () => {
      try {
        const data = await reportService.getBedCapacity(ALL_DEPARTMENTS_SCOPE, {
          signal: controller.signal,
        })
        if (!active) return
        setBedState({ settledKey: requestKey, data, error: null })
      } catch (err) {
        if (!active || isAbortError(err)) return
        setBedState({
          settledKey: requestKey,
          data: null,
          error: formatReportError(err, "Không thể tải công suất giường."),
        })
      }
    }

    const loadStaff = async () => {
      try {
        const [activeRes, lockedRes, ...roleResults] = await Promise.all([
          adminAccountService.listStaffAccounts(
            { status: "ACTIVE", page: 0, size: 1 },
            { signal: controller.signal },
          ),
          adminAccountService.listStaffAccounts(
            { status: "LOCKED", page: 0, size: 1 },
            { signal: controller.signal },
          ),
          ...ROLE_BREAKDOWN_META.map(({ role }) =>
            adminAccountService.listStaffAccounts(
              { role, status: "ACTIVE", page: 0, size: 1 },
              { signal: controller.signal },
            ),
          ),
        ])
        if (!active) return
        const byRole = {
          DOCTOR: 0,
          NURSE: 0,
          PARACLINICAL_TECHNICIAN: 0,
          RECEPTIONIST: 0,
          ADMIN: 0,
        } satisfies Record<StaffRole, number>
        ROLE_BREAKDOWN_META.forEach(({ role }, idx) => {
          byRole[role] = roleResults[idx]?.pagination.totalElements ?? 0
        })
        setStaffState({
          settledKey: requestKey,
          data: {
            activeTotal: activeRes.pagination.totalElements,
            lockedTotal: lockedRes.pagination.totalElements,
            byRole,
          },
          error: null,
        })
      } catch (err) {
        if (!active || isAbortError(err)) return
        setStaffState({
          settledKey: requestKey,
          data: null,
          error: getErrorMessage(err, "Không thể tải thống kê nhân sự."),
        })
      }
    }

    const loadAudit = async () => {
      try {
        const res = await auditLogService.searchAuditLogs(
          { from: today, to: today, page: 0, size: 5 },
          { signal: controller.signal },
        )
        if (!active) return
        setAuditState({
          settledKey: requestKey,
          data: {
            total: res.pagination.totalElements,
            items: res.items,
          },
          error: null,
        })
      } catch (err) {
        if (!active || isAbortError(err)) return
        setAuditState({
          settledKey: requestKey,
          data: null,
          error: getErrorMessage(err, "Không thể tải nhật ký hôm nay."),
        })
      }
    }

    void Promise.allSettled([
      loadVolume(),
      loadBeds(),
      loadStaff(),
      loadAudit(),
    ])

    return () => {
      active = false
      controller.abort()
    }
  }, [today, requestKey])

  const volumeLoading = volumeState.settledKey !== requestKey
  const bedLoading = bedState.settledKey !== requestKey
  const staffLoading = staffState.settledKey !== requestKey
  const auditLoading = auditState.settledKey !== requestKey
  const anyLoading = volumeLoading || bedLoading || staffLoading || auditLoading

  const volume = volumeLoading ? null : volumeState.data
  const volumeError = volumeLoading ? null : volumeState.error
  const bedReport = bedLoading ? null : bedState.data
  const bedError = bedLoading ? null : bedState.error
  const staff = staffLoading ? null : staffState.data
  const staffError = staffLoading ? null : staffState.error
  const audit = auditLoading ? null : auditState.data
  const auditError = auditLoading ? null : auditState.error

  const totalIntakesToday = volume
    ? volume.outpatientVisits + volume.inpatientAdmissions
    : 0
  const bedCounts = bedReport?.statusCounts ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
          Tổng quan vận hành
        </h1>
        <Button
          size="sm"
          variant="secondary"
          disabled={anyLoading}
          onClick={() => {
            clearApiCache()
            setReloadNonce((n) => n + 1)
          }}
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${anyLoading ? "animate-spin" : ""}`}
          />
          Làm mới
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportKpi
          compact
          label="Tiếp nhận hôm nay"
          value={
            volumeLoading
              ? "…"
              : volumeError
                ? "—"
                : formatIntegerVi(totalIntakesToday)
          }
          note={
            volumeLoading
              ? "Đang tải…"
              : volumeError
                ? volumeError
                : totalIntakesToday === 0
                  ? "Chưa có lượt tiếp nhận"
                  : `${formatIntegerVi(volume?.outpatientVisits ?? 0)} ngoại trú · ${formatIntegerVi(volume?.inpatientAdmissions ?? 0)} nhập viện`
          }
          tone={volumeError ? "gray" : "blue"}
          onClick={() => onNavigateTab("rpt01")}
          icon={<Activity aria-hidden="true" className="size-4" />}
        />

        <ReportKpi
          compact
          label="Công suất giường"
          value={
            bedLoading
              ? "…"
              : bedError
                ? "—"
                : formatPercentVi(bedReport?.occupancyRate)
          }
          note={
            bedLoading
              ? "Đang tải…"
              : bedError
                ? bedError
                : bedReport && !bedReport.empty
                  ? bedCounts
                    ? `${formatIntegerVi(bedCounts.occupied)}/${formatIntegerVi(bedReport.totalBeds)} đang dùng · ${formatIntegerVi(bedCounts.available)} trống`
                    : `${formatIntegerVi(bedReport.totalBeds)} giường · — đang dùng · — trống`
                  : "Chưa cấu hình giường bệnh"
          }
          tone={
            bedLoading ||
            bedError ||
            !bedReport ||
            bedReport.empty ||
            bedReport.occupancyRate === null
              ? "gray"
              : bedReport.occupancyRate >= 95
                ? "red"
                : bedReport.occupancyRate >= 85
                  ? "amber"
                  : "green"
          }
          onClick={() => onNavigateTab("rpt02")}
          icon={<Bed aria-hidden="true" className="size-4" />}
        />

        <ReportKpi
          compact
          label="Nhân sự hoạt động"
          value={
            staffLoading
              ? "…"
              : staffError
                ? "—"
                : formatIntegerVi(staff?.activeTotal ?? 0)
          }
          note={
            staffLoading
              ? "Đang tải…"
              : staffError
                ? staffError
                : `${formatIntegerVi(staff?.byRole.DOCTOR ?? 0)} bác sĩ · ${formatIntegerVi(staff?.lockedTotal ?? 0)} bị khóa`
          }
          tone={staffError ? "gray" : "green"}
          onClick={() => onNavigateTab("accounts")}
          icon={<Users aria-hidden="true" className="size-4" />}
        />

        <ReportKpi
          compact
          label="Nhật ký hôm nay"
          value={
            auditLoading
              ? "…"
              : auditError
                ? "—"
                : formatIntegerVi(audit?.total ?? 0)
          }
          note={
            auditLoading
              ? "Đang tải…"
              : auditError
                ? auditError
                : "Sự kiện hệ thống hôm nay"
          }
          tone={auditError ? "gray" : "default"}
          onClick={() => onNavigateTab("audit")}
          icon={<FileText aria-hidden="true" className="size-4" />}
        />
      </div>

      <ReportPanel
        title="Công suất giường theo khoa"
        actions={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onNavigateTab("rpt02")}
          >
            Xem báo cáo
          </Button>
        }
      >
        {bedError ? (
          <div className="p-5">
            <Notice tone="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{bedError}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  Thử lại
                </Button>
              </div>
            </Notice>
          </div>
        ) : (
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="bg-subsurface">
                <th className={TH}>Khoa</th>
                <th className={`${TH} text-right`}>Tổng giường</th>
                <th className={`${TH} text-right`}>Đang dùng</th>
                <th className={`${TH} text-right`}>Trống</th>
                <th className={`${TH} text-right`}>Khử khuẩn / bảo trì</th>
                <th className={TH}>Công suất</th>
              </tr>
            </thead>
            <tbody>
              {bedLoading ? (
                <tr>
                  <td colSpan={6} className="px-5">
                    <LoadingState
                      compact
                      size="sm"
                      label="Đang tải công suất giường…"
                    />
                  </td>
                </tr>
              ) : !bedReport ||
                bedReport.empty ||
                bedReport.departments.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-text-muted"
                  >
                    Chưa có dữ liệu giường bệnh theo khoa.
                  </td>
                </tr>
              ) : (
                bedReport.departments.map((dept) => {
                  const unavailable =
                    dept.statusCounts.pendingDisinfection +
                    dept.statusCounts.maintenance
                  const pctWidth = Math.min(
                    100,
                    Math.max(0, dept.occupancyRate ?? 0),
                  )
                  return (
                    <tr key={dept.departmentCode} className={TR_HOVER}>
                      <td className={`${TD} font-medium text-text-primary`}>
                        {dept.departmentName?.trim() ||
                          getDepartmentName(dept.departmentCode)}
                      </td>
                      <td className={`${TD} text-right font-mono`}>
                        {formatIntegerVi(dept.totalBeds)}
                      </td>
                      <td className={`${TD} text-right font-mono`}>
                        {formatIntegerVi(dept.statusCounts.occupied)}
                      </td>
                      <td className={`${TD} text-right font-mono`}>
                        <span
                          className={
                            dept.statusCounts.available === 0
                              ? "font-bold text-sptt-red"
                              : "font-semibold text-sptt-stable"
                          }
                        >
                          {formatIntegerVi(dept.statusCounts.available)}
                        </span>
                      </td>
                      <td className={`${TD} text-right font-mono`}>
                        {formatIntegerVi(unavailable)}
                      </td>
                      <td className={TD}>
                        <div className="flex items-center gap-2.5">
                          <div className="h-2.5 w-28 overflow-hidden rounded-full bg-subsurface">
                            <div
                              className={`admin-bar-fill h-full rounded-full ${getBedBarColor(dept.occupancyRate)}`}
                              style={{ width: `${pctWidth}%` }}
                            />
                          </div>
                          <span className="w-14 font-mono text-xs font-semibold tabular-nums text-text-secondary">
                            {formatPercentVi(dept.occupancyRate)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        )}
      </ReportPanel>

      <div className="grid gap-6 xl:grid-cols-2">
        <ReportPanel
          title="Nhân sự theo vai trò"
          actions={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onNavigateTab("accounts")}
            >
              Quản lý tài khoản
            </Button>
          }
        >
          {staffError ? (
            <div className="p-5">
              <Notice tone="error">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{staffError}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setReloadNonce((n) => n + 1)}
                  >
                    Thử lại
                  </Button>
                </div>
              </Notice>
            </div>
          ) : staffLoading ? (
            <LoadingState
              compact
              size="sm"
              label="Đang tải thống kê nhân sự…"
            />
          ) : (
            <div className="divide-y divide-border-subtle">
              {ROLE_BREAKDOWN_META.map(({ role, label }) => {
                const count = staff?.byRole[role] ?? 0
                return (
                  <div
                    key={role}
                    className="flex items-center justify-between px-5 py-3.5 text-sm"
                  >
                    <span className="text-text-secondary">{label}</span>
                    <strong className="font-mono tabular-nums text-text-primary">
                      {formatIntegerVi(count)}
                    </strong>
                  </div>
                )
              })}
              <div className="flex items-center justify-between bg-subsurface/60 px-5 py-3 text-xs text-text-muted">
                <span>Tài khoản đang bị khóa</span>
                <strong className="font-mono tabular-nums text-text-secondary">
                  {formatIntegerVi(staff?.lockedTotal ?? 0)}
                </strong>
              </div>
            </div>
          )}
        </ReportPanel>

        <ReportPanel
          title="Hoạt động hôm nay"
          actions={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onNavigateTab("audit")}
            >
              Xem nhật ký
            </Button>
          }
        >
          {auditError ? (
            <div className="p-5">
              <Notice tone="error">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{auditError}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setReloadNonce((n) => n + 1)}
                  >
                    Thử lại
                  </Button>
                </div>
              </Notice>
            </div>
          ) : auditLoading ? (
            <LoadingState
              compact
              size="sm"
              label="Đang tải nhật ký hôm nay…"
            />
          ) : !audit || audit.items.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-text-muted">
              Chưa có hoạt động nào được ghi nhận hôm nay.
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {audit.items.map((item) => {
                const actionMeta = getAuditActionMeta(item.actionType)
                const actor =
                  item.actorUsername || item.actorStaffId || "Hệ thống"
                const isSuccess = item.outcome === "SUCCESS"
                return (
                  <div
                    key={item.logId}
                    className="flex items-start justify-between gap-3 px-5 py-3.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-text-primary">
                          {actionMeta.label}
                        </span>
                        <span className="font-mono text-xs text-text-muted">
                          {item.targetId || item.dataEntity}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-text-muted">
                        {actor} · {formatAuditTimestamp(item.timestamp)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-heading text-xs font-semibold ${
                        isSuccess
                          ? "border-sptt-stable-border/40 bg-sptt-stable-bg text-sptt-stable"
                          : "border-sptt-red-border/40 bg-sptt-red-bg text-sptt-red"
                      }`}
                    >
                      {isSuccess ? "Thành công" : "Thất bại"}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </ReportPanel>
      </div>
    </div>
  )
}
