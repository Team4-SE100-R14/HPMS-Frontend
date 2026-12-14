import { useMemo, useState } from "react"
import Button from "@/components/ui/Button"
import NamedIcon from "@/components/ui/NamedIcon"
import { isMaintenanceBedStatus } from "@/services/inpatientCareService"
import type { UserRole } from "@/types/account"
import type { PaginationMeta } from "@/types/common"
import type {
  BedCardResponse,
  BedFilterDepartmentResponse,
  BedFilterStatus,
  InpatientQueueItemResponse,
} from "@/types/inpatient"
import BedCard from "./BedCard"
import type { RecordVitalSnapshot } from "./inpatientVitals"
import WaitingList from "./WaitingList"

function SummaryChip({
  label,
  count,
  tone,
}: {
  label: string
  count: number
  tone: "green" | "blue" | "gray"
}) {
  const styles = {
    green: "border-emerald-200 bg-emerald-50 text-emerald-700",
    blue: "border-blue-200 bg-blue-50 text-blue-700",
    gray: "border-slate-200 bg-slate-100 text-slate-600",
  }
  return (
    <div
      className={`rounded-full border px-3 py-1.5 text-xs font-bold ${styles[tone]}`}
    >
      {label}: <span className="text-sm">{count}</span>
    </div>
  )
}

const SELECT =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-cyan-600"

export default function BedBoardPage({
  beds,
  bedsLoading = false,
  bedsError = null,
  onRetryBeds,
  filters,
  queueItems,
  queueMeta,
  queueLoading = false,
  queueError = null,
  onRetryQueue,
  onQueuePageChange,
  role,
  onAllocate,
  onPickEmptyBed,
  onTransfer,
  onViewRecord,
  onViewQueueRecord,
  onRecordVitals,
  onMarkReady,
  department: controlledDepartment,
  onDepartmentChange,
  room: controlledRoom,
  onRoomChange,
  status: controlledStatus,
  onStatusChange,
  search: controlledSearch,
  onSearchChange,
  hideHeader = false,
  hideFilters = false,
  hideWaitingSidebar = false,
  vitalSnapshots,
  flashingBedId,
  markingBedId,
}: {
  beds: BedCardResponse[]
  bedsLoading?: boolean
  bedsError?: string | null
  onRetryBeds?: () => void
  filters: BedFilterDepartmentResponse[]
  queueItems: InpatientQueueItemResponse[]
  queueMeta?: PaginationMeta | null
  queueLoading?: boolean
  queueError?: string | null
  onRetryQueue?: () => void
  onQueuePageChange?: (nextPage: number) => void
  role: UserRole
  onAllocate: (record: InpatientQueueItemResponse) => void
  onPickEmptyBed: (bed: BedCardResponse) => void
  onTransfer: (bed: BedCardResponse) => void
  onViewRecord: (bed: BedCardResponse) => void
  onViewQueueRecord?: (record: InpatientQueueItemResponse) => void
  onRecordVitals?: (bed: BedCardResponse) => void
  onMarkReady: (bed: BedCardResponse) => void
  department?: string
  onDepartmentChange?: (value: string) => void
  room?: string
  onRoomChange?: (value: string) => void
  status?: BedFilterStatus | ""
  onStatusChange?: (value: BedFilterStatus | "") => void
  search?: string
  onSearchChange?: (value: string) => void
  hideHeader?: boolean
  hideFilters?: boolean
  hideWaitingSidebar?: boolean
  vitalSnapshots?: Record<string, RecordVitalSnapshot>
  flashingBedId?: string | null
  markingBedId?: string | null
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [localSearch, setLocalSearch] = useState("")
  const [localDepartment, setLocalDepartment] = useState("")
  const [localRoom, setLocalRoom] = useState("")
  const [localStatus, setLocalStatus] = useState<BedFilterStatus | "">("")

  const search = controlledSearch ?? localSearch
  const department = controlledDepartment ?? localDepartment
  const room = controlledRoom ?? localRoom
  const status = controlledStatus ?? localStatus

  const setSearch = (value: string) => {
    if (onSearchChange) onSearchChange(value)
    else setLocalSearch(value)
  }
  const setDepartment = (value: string) => {
    if (onDepartmentChange) onDepartmentChange(value)
    else setLocalDepartment(value)
  }
  const setRoom = (value: string) => {
    if (onRoomChange) onRoomChange(value)
    else setLocalRoom(value)
  }
  const setStatus = (value: BedFilterStatus | "") => {
    if (onStatusChange) onStatusChange(value)
    else setLocalStatus(value)
  }

  const roomOptions = useMemo(() => {
    if (!department) {
      return Array.from(new Set(filters.flatMap((dept) => dept.rooms)))
    }
    return (
      filters.find((dept) => dept.departmentCode === department)?.rooms ?? []
    )
  }, [filters, department])

  const counts = useMemo(() => {
    let available = 0
    let occupied = 0
    let maintenance = 0
    for (const card of beds) {
      if (card.bedStatus === "AVAILABLE") available += 1
      else if (card.bedStatus === "OCCUPIED") occupied += 1
      else if (isMaintenanceBedStatus(card.bedStatus)) maintenance += 1
    }
    return { available, occupied, maintenance, total: beds.length }
  }, [beds])

  const visibleBeds = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("vi")
    return beds.filter((card) => {
      if (!term) return true
      return (
        card.bedId.toLocaleLowerCase("vi").includes(term) ||
        card.bedLabel.toLocaleLowerCase("vi").includes(term) ||
        (card.patientName ?? "").toLocaleLowerCase("vi").includes(term) ||
        (card.patientCode ?? "").toLocaleLowerCase("vi").includes(term) ||
        (card.inpatientId ?? "").toLocaleLowerCase("vi").includes(term)
      )
    })
  }, [beds, search])

  return (
    <div>
      {(!hideHeader || !hideFilters) && (
        <div className="mb-6">
          {!hideHeader && (
            <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  Quản lý giường bệnh
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Theo dõi công suất và tình trạng giường nội trú trực tuyến
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SummaryChip label="Trống" count={counts.available} tone="green" />
                <SummaryChip
                  label="Đang sử dụng"
                  count={counts.occupied}
                  tone="blue"
                />
                <SummaryChip
                  label="Bảo trì"
                  count={counts.maintenance}
                  tone="gray"
                />
                <div className="ml-2 flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                  </span>
                  Cập nhật trực tiếp
                </div>
              </div>
            </div>
          )}

          {!hideFilters && (
            <div className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:flex-row">
              <select
                aria-label="Lọc theo khoa"
                value={department}
                onChange={(event) => {
                  const nextDept = event.target.value
                  setDepartment(nextDept)
                  const nextRooms =
                    filters.find((d) => d.departmentCode === nextDept)?.rooms ??
                    []
                  if (room && nextDept && !nextRooms.includes(room)) {
                    setRoom("")
                  }
                }}
                className={SELECT}
              >
                <option value="">Tất cả khoa phụ trách</option>
                {filters.map((item) => (
                  <option key={item.departmentCode} value={item.departmentCode}>
                    {item.departmentName}
                  </option>
                ))}
              </select>
              <select
                aria-label="Lọc theo phòng"
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                className={SELECT}
              >
                <option value="">Tất cả phòng / khu</option>
                {roomOptions.map((item) => (
                  <option key={item} value={item}>
                    Phòng {item}
                  </option>
                ))}
              </select>
              <select
                aria-label="Lọc theo trạng thái giường"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as BedFilterStatus | "")
                }
                className={SELECT}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="AVAILABLE">Giường trống</option>
                <option value="OCCUPIED">Đang sử dụng</option>
                <option value="MAINTENANCE">Bảo trì / Khử khuẩn</option>
              </select>
              <div className="relative flex-1 md:max-w-md">
                <NamedIcon
                  name="search"
                  className="absolute left-3 top-2.5 size-5 text-slate-400"
                />
                <input
                  aria-label="Tìm theo tên bệnh nhân, mã BN hoặc mã giường"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm theo tên bệnh nhân, mã BN hoặc mã giường"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:ring-3 focus:ring-cyan-100"
                />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-5 xl:flex-row">
        {!hideWaitingSidebar && (
          <WaitingList
            collapsed={collapsed}
            onToggle={() => setCollapsed(!collapsed)}
            records={queueItems}
            meta={queueMeta}
            loading={queueLoading}
            error={queueError}
            role={role}
            onRetry={onRetryQueue}
            onPageChange={onQueuePageChange}
            onAllocate={onAllocate}
            onViewRecord={onViewQueueRecord}
          />
        )}

        <div className="min-w-0 flex-1 space-y-6">
          {hideHeader && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="text-sm font-bold text-slate-800">
                Danh sách giường bệnh ({visibleBeds.length})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SummaryChip
                  label="Trống"
                  count={counts.available}
                  tone="green"
                />
                <SummaryChip
                  label="Đang sử dụng"
                  count={counts.occupied}
                  tone="blue"
                />
                <SummaryChip
                  label="Bảo trì"
                  count={counts.maintenance}
                  tone="gray"
                />
              </div>
            </div>
          )}

          {bedsError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{bedsError}</span>
              {onRetryBeds && (
                <Button variant="secondary" size="sm" onClick={onRetryBeds}>
                  Thử lại
                </Button>
              )}
            </div>
          )}

          {bedsLoading && beds.length === 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              {[0, 1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-56 animate-pulse rounded-xl bg-white/80"
                />
              ))}
            </div>
          ) : visibleBeds.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              {visibleBeds.map((card) => (
                <BedCard
                  key={card.bedId}
                  card={card}
                  role={role}
                  liveSnapshot={
                    card.inpatientId
                      ? vitalSnapshots?.[card.inpatientId]
                      : undefined
                  }
                  flashing={flashingBedId === card.bedId}
                  markingReady={markingBedId === card.bedId}
                  onPickEmpty={() => onPickEmptyBed(card)}
                  onViewRecord={() => onViewRecord(card)}
                  onRecordVitals={
                    onRecordVitals ? () => onRecordVitals(card) : undefined
                  }
                  onTransfer={() => onTransfer(card)}
                  onMarkReady={() => onMarkReady(card)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-slate-500">
              Không có giường bệnh nào phù hợp bộ lọc hiện tại.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
