import Button from "@/components/ui/Button"
import { ChevronLeft, ChevronRight } from "@/components/ui/Icon"
import NamedIcon from "@/components/ui/NamedIcon"
import {
  formatInpatientDateTime,
  formatWaitingDuration,
} from "@/services/inpatientCareService"
import type { UserRole } from "@/types/account"
import type { PaginationMeta } from "@/types/common"
import type { InpatientQueueItemResponse } from "@/types/inpatient"
import { canAllocateBed } from "./inpatientVitals"

export default function WaitingList({
  collapsed,
  onToggle,
  records,
  meta,
  loading = false,
  error = null,
  role,
  onRetry,
  onPageChange,
  onAllocate,
  onViewRecord,
}: {
  collapsed: boolean
  onToggle: () => void
  records: InpatientQueueItemResponse[]
  meta?: PaginationMeta | null
  loading?: boolean
  error?: string | null
  role: UserRole
  onRetry?: () => void
  onPageChange?: (nextPage: number) => void
  onAllocate: (record: InpatientQueueItemResponse) => void
  onViewRecord?: (record: InpatientQueueItemResponse) => void
}) {
  const totalCount = meta?.totalElements ?? records.length
  const page = meta?.page ?? 0
  const totalPages = meta?.totalPages ?? 1

  return (
    <aside
      className={`shrink-0 self-start rounded-xl border border-slate-200 bg-white shadow-sm transition-all ${
        collapsed ? "w-16" : "w-full xl:w-80"
      }`}
    >
      <div
        className={`flex items-center border-b border-slate-200 p-4 ${
          collapsed ? "justify-center" : "justify-between"
        }`}
      >
        {!collapsed && (
          <div>
            <h2 className="font-extrabold text-slate-900">Chờ xếp giường</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {totalCount} người bệnh đang chờ
            </p>
          </div>
        )}
        <button
          type="button"
          aria-label={collapsed ? "Mở danh sách chờ" : "Thu gọn danh sách chờ"}
          onClick={onToggle}
          className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100"
        >
          <NamedIcon
            name="chevron"
            className={`size-5 transition ${collapsed ? "" : "rotate-180"}`}
          />
        </button>
      </div>
      {!collapsed && (
        <div className="space-y-3 p-3">
          {error && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <p>{error}</p>
              {onRetry && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onRetry}
                >
                  Thử lại
                </Button>
              )}
            </div>
          )}

          {loading && records.length === 0 && (
            <div className="space-y-2">
              {[0, 1].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-lg bg-slate-100"
                />
              ))}
            </div>
          )}

          {!loading && !error && records.length === 0 && (
            <div className="rounded-lg bg-slate-50 py-8 text-center text-xs text-slate-500">
              Không có người bệnh nào đang chờ xếp giường.
            </div>
          )}

          {records.map((record) => (
            <article
              key={record.inpatientId}
              className="rounded-lg border border-slate-200 p-3 transition hover:border-cyan-200 hover:shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-cyan-50 text-xs font-bold text-cyan-700">
                  {record.patientFullName
                    .split(" ")
                    .slice(-2)
                    .map((word) => word[0] ?? "")
                    .join("")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-slate-900">
                    {record.patientFullName}
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-cyan-700">
                    {record.inpatientId} · {record.patientId}
                  </div>
                </div>
              </div>
              <div className="mt-3 space-y-1 text-xs text-slate-500">
                <div className="font-semibold text-slate-700">
                  {record.departmentName}
                </div>
                <div className="line-clamp-2">
                  {record.icd10Code ? `${record.icd10Code} · ` : ""}
                  {record.admissionDiagnosis}
                </div>
                <div>
                  Chỉ định: {formatInpatientDateTime(record.indicatedAt)} (Chờ{" "}
                  {formatWaitingDuration(record.waitingMinutes)})
                </div>
                {record.attendingDoctor?.fullName && (
                  <div>BS phụ trách: {record.attendingDoctor.fullName}</div>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                {onViewRecord && (
                  <Button
                    variant="ghost"
                    className="!px-2.5 !py-2 text-xs"
                    onClick={() => onViewRecord(record)}
                  >
                    Hồ sơ
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={!canAllocateBed(role)}
                  className="inline-flex flex-1 items-center justify-center gap-2 !py-2 text-xs"
                  onClick={() => onAllocate(record)}
                >
                  <NamedIcon name="bed" className="size-4" />
                  Xếp giường
                </Button>
              </div>
            </article>
          ))}

          {meta && meta.totalPages > 1 && onPageChange && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs text-slate-600">
              <span>
                Trang {page + 1}/{Math.max(1, totalPages)}
              </span>
              <div className="flex gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!meta.hasPrevious || loading}
                  onClick={() => onPageChange(Math.max(0, page - 1))}
                  aria-label="Trang danh sách chờ trước"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!meta.hasNext || loading}
                  onClick={() => onPageChange(page + 1)}
                  aria-label="Trang danh sách chờ sau"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
