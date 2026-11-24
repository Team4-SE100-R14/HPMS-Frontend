import { useState } from "react"
import {
  canAllocate,
  canMarkBedReady,
  canTransfer,
  type Bed,
  type InpatientRecord,
} from "@/utils/inpatient"
import type { UserRole } from "@/types/account"
import Button from "@/components/ui/Button"
import NamedIcon from "@/components/ui/NamedIcon"
import Tooltip from "@/components/ui/Tooltip"
import {
  canRecordVitals,
  classify,
  formatValue,
  METRICS,
  type RecordVitalSnapshot,
} from "./inpatientVitals"

const STATE_STYLES = {
  empty: "border-bed-available-border bg-bed-available-bg/55",
  occupied: "border-bed-occupied-border bg-bed-occupied-bg/55",
  maintenance:
    "border-bed-maintenance-border bg-bed-maintenance-bg bed-maintenance-hatch",
}

export default function BedCard({
  bed,
  record,
  role,
  vitalSnapshot,
  flashing = false,
  onPickEmpty,
  onViewRecord,
  onRecordVitals,
  onTransfer,
  onMarkReady,
}: {
  bed: Bed
  record?: InpatientRecord
  role: UserRole
  vitalSnapshot?: RecordVitalSnapshot
  flashing?: boolean
  onPickEmpty: () => void
  onViewRecord: () => void
  onRecordVitals?: () => void
  onTransfer: () => void
  onMarkReady: () => void
}) {
  const [menu, setMenu] = useState(false)
  const allowAllocate = canAllocate(role)
  const allowMarkReady = canMarkBedReady(role)
  const nurseCanRecord = canRecordVitals(role)

  const alertHalo =
    bed.status === "occupied" && bed.alert === "critical"
      ? "border-2 !border-sptt-red-border shadow-[var(--halo-red-alert)]"
      : bed.status === "occupied" && bed.alert === "warning"
        ? "border-2 !border-sptt-yellow-border shadow-[var(--halo-yellow-alert)]"
        : ""

  const flashClass =
    flashing && bed.status === "occupied"
      ? bed.alert === "critical"
        ? "animate-alert-red"
        : "animate-alert-yellow"
      : ""

  return (
    <article
      className={`relative flex min-h-56 flex-col rounded-xl border p-4 shadow-clinical-xs interactive-peek transition-[border-color,box-shadow,background-color] duration-150 hover:shadow-clinical-sm ${
        STATE_STYLES[bed.status]
      } ${alertHalo} ${flashClass}`}
    >
      <div className="mb-3 flex items-start justify-between">
        <div>
          <div className="font-mono text-xs font-bold tracking-wide text-text-secondary">
            {bed.code}
          </div>
          <Tooltip
            content={
              bed.status === "empty"
                ? "Giường trống sẵn sàng tiếp nhận bệnh nhân nội trú mới"
                : bed.status === "occupied"
                  ? "Giường đang điều trị • Bệnh án nội trú liên kết hợp lệ"
                  : "Đang khử khuẩn / bảo trì buồng bệnh • Cần điều dưỡng xác nhận sẵn sàng"
            }
          >
            <div
              className={`mt-2 inline-flex cursor-help items-center gap-1.5 rounded-full border px-2.5 py-1 font-heading text-xs font-semibold ${
                bed.status === "empty"
                  ? "border-bed-available-border/40 bg-bed-available-bg text-bed-available"
                  : bed.status === "occupied"
                    ? "border-bed-occupied-border/40 bg-bed-occupied-bg text-bed-occupied"
                    : "border-bed-maintenance-border bg-surface text-bed-maintenance"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  bed.status === "empty"
                    ? "bg-bed-available-border"
                    : bed.status === "occupied"
                      ? "bg-bed-occupied-border"
                      : "bg-bed-maintenance-border"
                }`}
              />
              {bed.status === "empty"
                ? "Trống"
                : bed.status === "occupied"
                  ? "Đang sử dụng"
                  : "Bảo trì"}
            </div>
          </Tooltip>
        </div>
        {bed.status === "occupied" && record && (
          <div className="relative">
            <button
              type="button"
              aria-label={`Tùy chọn giường ${bed.code}`}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
              className="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface hover:text-text-primary"
            >
              <NamedIcon name="more-vertical" className="size-4" />
            </button>
            {menu && (
              <div className="absolute right-0 top-9 z-40 w-40 overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated py-1 shadow-clinical-md">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false)
                    onViewRecord()
                  }}
                  className="w-full cursor-pointer px-3 py-2 text-left font-heading text-xs font-semibold text-text-secondary transition-colors hover:bg-subsurface"
                >
                  Xem bệnh án
                </button>
                {nurseCanRecord && onRecordVitals && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenu(false)
                      onRecordVitals()
                    }}
                    className="w-full cursor-pointer px-3 py-2 text-left font-heading text-xs font-semibold text-text-secondary transition-colors hover:bg-subsurface"
                  >
                    Nhập sinh hiệu
                  </button>
                )}
                {canTransfer(role) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenu(false)
                      onTransfer()
                    }}
                    className="w-full cursor-pointer px-3 py-2 text-left font-heading text-xs font-semibold text-text-secondary transition-colors hover:bg-subsurface"
                  >
                    Chuyển giường
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {bed.status === "empty" && (
        <button
          type="button"
          disabled={!allowAllocate}
          onClick={onPickEmpty}
          className="flex h-32 w-full flex-1 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-bed-available-border/60 bg-surface/70 text-bed-available transition-colors duration-150 hover:border-bed-available-border hover:bg-bed-available-bg disabled:cursor-not-allowed disabled:opacity-60"
        >
          <NamedIcon name="bed" className="mb-2 size-7" />
          <span className="font-heading text-sm font-bold">Sẵn sàng</span>
          <span className="mt-1 text-xs text-bed-available">
            {allowAllocate ? "Chọn để xếp giường" : "Chưa có quyền xếp giường"}
          </span>
        </button>
      )}

      {bed.status === "occupied" && record && (
        <div className="flex flex-1 flex-col">
          {bed.alert && (
            <div className="absolute right-3 top-14 z-10">
              <Tooltip
                position="left"
                content={
                  <div className="space-y-0.5">
                    <p className="font-bold text-slate-100">
                      {bed.alert === "critical"
                        ? "Nguy kịch (Cảnh báo đỏ)"
                        : "Cảnh báo sớm (Vàng)"}
                    </p>
                    <p className="text-slate-300">{bed.alertText}</p>
                  </div>
                }
              >
                <div
                  className={`flex size-8 cursor-help items-center justify-center rounded-full text-surface shadow-clinical-md ${
                    bed.alert === "critical"
                      ? "animate-alert-red bg-sptt-red-border"
                      : "animate-alert-yellow bg-sptt-yellow-border"
                  }`}
                >
                  <NamedIcon name="alert" className="size-4" />
                </div>
              </Tooltip>
            </div>
          )}
          <div className="mb-3 pr-8">
            <button
              type="button"
              onClick={onViewRecord}
              className="cursor-pointer text-left font-heading text-base font-bold text-text-primary hover:text-brand-deep"
            >
              {record.patientName}
            </button>
            <Tooltip content="Mã bệnh nhân & Số lưu trữ bệnh án nội trú">
              <div className="mt-1 cursor-help font-mono text-xs font-semibold text-brand-deep">
                {record.patientCode} · {record.id}
              </div>
            </Tooltip>
          </div>
          <div className="space-y-1.5 border-t border-border-subtle/80 pt-2.5 text-xs text-text-secondary">
            <div className="flex items-center gap-2">
              <NamedIcon name="calendar" className="size-4 text-text-muted" />
              <span className="tabular-nums">Nhập viện: {record.admittedAt}</span>
            </div>
            <div className="flex items-center gap-2">
              <NamedIcon name="stethoscope" className="size-4 text-text-muted" />
              <span className="truncate">{record.doctor}</span>
            </div>
          </div>
          {vitalSnapshot && (
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-border-subtle/60 pt-2.5">
              {(["spo2", "pulse", "temp"] as const).map((key) => {
                const meta = METRICS.find((item) => item.key === key)!
                const val = vitalSnapshot.values[key]
                const level = classify(key, val)
                const chipStyle =
                  level === "red"
                    ? "border-sptt-red-border bg-sptt-red-bg text-sptt-red"
                    : level === "yellow"
                      ? "border-sptt-yellow-border bg-sptt-yellow-bg text-sptt-yellow"
                      : level === "missing"
                        ? "border-dashed border-sptt-incomplete-border bg-sptt-incomplete-bg text-sptt-incomplete"
                        : "border-border-subtle bg-surface/80 text-text-primary"
                return (
                  <div
                    key={key}
                    className={`rounded-md border px-1.5 py-1 text-center ${chipStyle}`}
                  >
                    <div className="text-[10px] font-medium opacity-80">
                      {meta.short}
                    </div>
                    <div className="font-mono text-[11px] font-bold">
                      {formatValue(key, val, true)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            <button
              type="button"
              onClick={onViewRecord}
              className="cursor-pointer text-xs font-semibold text-brand-deep hover:underline"
            >
              Chi tiết hồ sơ
            </button>
            {nurseCanRecord && onRecordVitals && (
              <button
                type="button"
                onClick={onRecordVitals}
                className="cursor-pointer rounded-md border border-brand-primary/30 bg-brand-surface px-2.5 py-1 text-xs font-semibold text-brand-deep transition-colors hover:bg-brand-primary/15"
              >
                Nhập sinh hiệu
              </button>
            )}
          </div>
        </div>
      )}

      {bed.status === "maintenance" && (
        <div className="flex h-32 flex-1 flex-col items-center justify-center text-center">
          <NamedIcon name="sparkles" className="mb-2 size-7 text-bed-maintenance" />
          <div className="font-heading text-sm font-semibold text-bed-maintenance">
            {bed.maintenance}
          </div>
          {allowMarkReady ? (
            <Button
              variant="secondary"
              className="mt-3 !px-3 !py-2 text-xs"
              onClick={onMarkReady}
            >
              Đánh dấu sẵn sàng
            </Button>
          ) : (
            <p className="mt-2 text-xs text-text-muted">
              Chờ điều dưỡng xác nhận sẵn sàng
            </p>
          )}
        </div>
      )}
    </article>
  )
}
