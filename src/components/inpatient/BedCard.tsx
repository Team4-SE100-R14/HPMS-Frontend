import { useEffect, useRef, useState } from "react"
import Button from "@/components/ui/Button"
import NamedIcon from "@/components/ui/NamedIcon"
import Tooltip from "@/components/ui/Tooltip"
import {
  BED_STATUS_META,
  formatInpatientDateTime,
  isMaintenanceBedStatus,
} from "@/services/inpatientCareService"
import type { UserRole } from "@/types/account"
import type { BedCardResponse } from "@/types/inpatient"
import {
  bedReadingsToSnapshot,
  canAllocateBed,
  canMarkBedReady,
  canRecordVitals,
  canTransferBed,
  classify,
  formatValue,
  METRICS,
  type RecordVitalSnapshot,
} from "./inpatientVitals"

function isCriticalCardStatus(status: string): boolean {
  return status === "CRITICAL" || status === "RED"
}

function isWarningCardStatus(status: string): boolean {
  return status === "WARNING" || status === "YELLOW"
}

function resolveCardContainerClass(
  card: BedCardResponse,
  severityTone: "red" | "yellow" | null,
): string {
  if (card.bedStatus === "AVAILABLE") {
    return "border-bed-available-border bg-bed-available-bg/55"
  }
  if (isMaintenanceBedStatus(card.bedStatus)) {
    return "border-bed-maintenance-border bg-bed-maintenance-bg bed-maintenance-hatch"
  }
  if (severityTone === "red") {
    return "border-2 !border-sptt-red-border bg-bed-occupied-bg/55 shadow-[var(--halo-red-alert)]"
  }
  if (severityTone === "yellow") {
    return "border-2 !border-sptt-yellow-border bg-bed-occupied-bg/55 shadow-[var(--halo-yellow-alert)]"
  }
  return "border-bed-occupied-border bg-bed-occupied-bg/55"
}

export default function BedCard({
  card,
  role,
  liveSnapshot,
  flashing = false,
  markingReady = false,
  onPickEmpty,
  onViewRecord,
  onRecordVitals,
  onTransfer,
  onMarkReady,
}: {
  card: BedCardResponse
  role: UserRole
  liveSnapshot?: RecordVitalSnapshot
  flashing?: boolean
  markingReady?: boolean
  onPickEmpty: () => void
  onViewRecord: () => void
  onRecordVitals?: () => void
  onTransfer: () => void
  onMarkReady: () => void
}) {
  const [menu, setMenu] = useState(false)
  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenu(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenu(false)
      }
    }
    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [menu])
  const allowAllocate = canAllocateBed(role)
  const allowMarkReady = canMarkBedReady(role)
  const allowTransfer = canTransferBed(role)
  const nurseCanRecord = canRecordVitals(role)

  const statusMeta =
    BED_STATUS_META[card.bedStatus] ?? BED_STATUS_META.AVAILABLE
  const maintenance = isMaintenanceBedStatus(card.bedStatus)
  const occupied = card.bedStatus === "OCCUPIED"
  const available = card.bedStatus === "AVAILABLE"

  const snapshot =
    liveSnapshot ?? bedReadingsToSnapshot(card.measuredAt, card.readings)

  const severityTone: "red" | "yellow" | null = liveSnapshot
    ? liveSnapshot.status === "red"
      ? "red"
      : liveSnapshot.status === "yellow"
        ? "yellow"
        : null
    : isCriticalCardStatus(card.cardStatus)
      ? "red"
      : isWarningCardStatus(card.cardStatus)
        ? "yellow"
        : snapshot?.status === "red"
          ? "red"
          : snapshot?.status === "yellow"
            ? "yellow"
            : null

  const flashClass =
    flashing && occupied
      ? severityTone === "red"
        ? "animate-alert-red"
        : "animate-alert-yellow"
      : ""

  return (
    <article
      className={`relative flex min-h-56 flex-col rounded-xl border p-4 shadow-clinical-xs interactive-peek transition-[border-color,box-shadow,background-color] duration-150 hover:shadow-clinical-sm ${resolveCardContainerClass(
        card,
        severityTone,
      )} ${flashClass}`}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="font-mono text-xs font-bold tracking-wide text-text-secondary">
            {card.bedLabel || card.bedId}
          </div>
          {card.bedLabel && card.bedLabel !== card.bedId && (
            <div className="font-mono text-[11px] text-text-muted">
              {card.bedId}
            </div>
          )}
          <Tooltip content={statusMeta.tooltip}>
            <div
              className={`mt-2 inline-flex cursor-help items-center gap-1.5 rounded-full border px-2.5 py-1 font-heading text-xs font-semibold ${statusMeta.badgeClass}`}
            >
              <span className={`size-1.5 rounded-full ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </div>
          </Tooltip>
        </div>

        {occupied && card.inpatientId && (
          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              aria-label={`Tùy chọn giường ${card.bedId}`}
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
                {allowTransfer && (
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

      {available && (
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

      {occupied && card.inpatientId && (
        <div className="flex flex-1 flex-col">
          {severityTone && (
            <div className="absolute right-3 top-14 z-10">
              <Tooltip
                position="left"
                content={
                  <div className="space-y-0.5">
                    <p className="font-bold text-slate-100">
                      {severityTone === "red"
                        ? "Nguy kịch (Cảnh báo đỏ)"
                        : "Cảnh báo sớm (Vàng)"}
                    </p>
                    {snapshot?.alertText && (
                      <p className="text-slate-300">{snapshot.alertText}</p>
                    )}
                  </div>
                }
              >
                <div
                  className={`flex size-8 cursor-help items-center justify-center rounded-full text-surface shadow-clinical-md ${
                    severityTone === "red"
                      ? "animate-alert-red bg-sptt-red-border"
                      : "animate-alert-yellow bg-sptt-yellow-border"
                  }`}
                >
                  <NamedIcon name="alert" className="size-4" />
                </div>
              </Tooltip>
            </div>
          )}

          <div className="mb-3 flex flex-col items-start gap-1 pr-8">
            <button
              type="button"
              onClick={onViewRecord}
              className="block cursor-pointer text-left font-heading text-base font-bold text-text-primary hover:text-brand-deep"
            >
              {card.patientName || "Bệnh nhân nội trú"}
            </button>
            <Tooltip content="Mã bệnh nhân & Mã bệnh án nội trú">
              <div className="cursor-help font-mono text-xs font-semibold text-brand-deep">
                {card.patientCode ?? "—"} · {card.inpatientId}
              </div>
            </Tooltip>
          </div>

          <div className="space-y-1.5 border-t border-border-subtle/80 pt-2.5 text-xs text-text-secondary">
            <div className="flex items-center gap-2">
              <NamedIcon name="clock" className="size-4 text-text-muted" />
              <span className="tabular-nums">
                Đo lúc: {formatInpatientDateTime(snapshot?.measuredAt || card.measuredAt)}
              </span>
            </div>
            {card.cardStatus === "INCOMPLETE" && (
              <span className="inline-flex rounded-full border border-dashed border-sptt-incomplete-border bg-sptt-incomplete-bg px-2 py-0.5 text-[11px] font-semibold text-sptt-incomplete">
                Thiếu sinh hiệu
              </span>
            )}
          </div>

          {snapshot && (
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-border-subtle/60 pt-2.5">
              {(["spo2", "pulse", "temp"] as const).map((key) => {
                const meta = METRICS.find((item) => item.key === key)!
                const val = snapshot.values[key]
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

      {maintenance && (
        <div className="flex h-32 flex-1 flex-col items-center justify-center text-center">
          <NamedIcon name="sparkles" className="mb-2 size-7 text-bed-maintenance" />
          <div className="font-heading text-sm font-semibold text-bed-maintenance">
            {card.bedStatus === "PENDING_DISINFECTION"
              ? "Chờ vệ sinh / khử khuẩn"
              : "Đang bảo trì / chờ vệ sinh"}
          </div>
          {allowMarkReady ? (
            <Button
              variant="secondary"
              disabled={markingReady}
              className="mt-3 !px-3 !py-2 text-xs"
              onClick={onMarkReady}
            >
              {markingReady ? "Đang cập nhật..." : "Đánh dấu sẵn sàng"}
            </Button>
          ) : (
            <p className="mt-2 text-xs text-text-muted">
              Chờ điều dưỡng hoặc bác sĩ xác nhận sẵn sàng
            </p>
          )}
        </div>
      )}
    </article>
  )
}
