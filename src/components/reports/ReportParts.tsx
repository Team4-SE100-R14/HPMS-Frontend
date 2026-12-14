import { useState, type ReactNode } from "react"
import Button from "@/components/ui/Button"
import NamedIcon, { type IconName } from "@/components/ui/NamedIcon"
import Tooltip from "@/components/ui/Tooltip"
import type { ReportFormat } from "@/types/analytics"
import { formatIntegerVi, formatPercentVi } from "@/utils/reports"

export type ReportState = "loading" | "data" | "error" | "empty"
export type ReportKpiTone = "default" | "green" | "blue" | "gray" | "red" | "amber"

export function ReportHeading({
  title,
  description,
  onExport,
  exportingFormat = null,
  exportDisabled = false,
}: {
  title: string
  description: string
  onExport: (format: ReportFormat) => void
  exportingFormat?: ReportFormat | null
  exportDisabled?: boolean
}) {
  const disabled = exportDisabled || exportingFormat !== null

  return (
    <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
      <div>
        <h1 className="font-heading text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-text-muted">
          {description}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={disabled}
          className="inline-flex items-center gap-2 transition-transform duration-150 hover:-translate-y-0.5"
          onClick={() => onExport("PDF")}
        >
          <NamedIcon name="download" className="size-4" />
          {exportingFormat === "PDF" ? "Đang xuất PDF..." : "Xuất PDF"}
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          className="inline-flex items-center gap-2 transition-transform duration-150 hover:-translate-y-0.5"
          onClick={() => onExport("XLSX")}
        >
          <NamedIcon name="download" className="size-4" />
          {exportingFormat === "XLSX"
            ? "Đang xuất Excel..."
            : "Xuất Excel (.xlsx)"}
        </Button>
      </div>
    </div>
  )
}

export function ReportLoadingState({
  message = "Đang tải dữ liệu báo cáo từ máy chủ...",
}: {
  message?: string
}) {
  return (
    <section
      className="rounded-xl border border-border-subtle bg-surface px-6 py-16 text-center shadow-clinical-xs"
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto size-8 animate-spin rounded-full border-3 border-brand-primary/25 border-t-brand-primary" />
      <p className="mt-3 text-sm font-medium text-text-secondary">{message}</p>
    </section>
  )
}

export function ReportKpi({
  label,
  value,
  tone = "default",
  note,
  icon,
  onClick,
  tooltip,
  compact = false,
}: {
  label: string
  value: string
  tone?: ReportKpiTone
  note?: string
  icon?: ReactNode
  onClick?: () => void
  tooltip?: string
  compact?: boolean
}) {
  const toneBar = {
    default: "bg-border-strong",
    green: "bg-sptt-stable-border",
    blue: "bg-brand-primary",
    gray: "bg-bed-maintenance-border",
    red: "bg-sptt-red-border",
    amber: "bg-sptt-yellow-border",
  }[tone]

  const valueColor = {
    default: "text-text-primary",
    green: "text-sptt-stable",
    blue: "text-brand-deep",
    gray: "text-text-secondary",
    red: "text-sptt-red",
    amber: "text-sptt-yellow",
  }[tone]

  const baseClass = `group admin-card-interactive w-full rounded-xl border border-border-subtle bg-surface text-left shadow-clinical-xs ${
    compact ? "p-4" : "min-h-36 p-5"
  } ${onClick ? "cursor-pointer interactive-tactile" : ""}`

  const body = (
    <>
      <div
        className={`mb-2.5 h-1 w-10 rounded-full transition-all duration-300 group-hover:w-full ${toneBar}`}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="font-heading text-xs font-semibold leading-5 text-text-secondary">
          {label}
        </div>
        {icon ? (
          <span className="shrink-0 rounded-lg bg-subsurface p-1.5 text-text-muted transition-all duration-200 group-hover:scale-110 group-hover:bg-brand-surface group-hover:text-brand-deep">
            {icon}
          </span>
        ) : (
          <span
            className={`mt-1 size-2.5 shrink-0 rounded-full transition-transform duration-200 group-hover:scale-125 ${toneBar}`}
          />
        )}
      </div>
      <div
        className={`mt-2 origin-left font-heading text-[26px] font-bold leading-[1.2] tracking-tight tabular-nums transition-transform duration-200 group-hover:scale-105 ${valueColor}`}
      >
        {value}
      </div>
      {note && <p className="mt-1.5 text-xs leading-5 text-text-muted">{note}</p>}
    </>
  )

  const card = onClick ? (
    <button type="button" onClick={onClick} className={baseClass}>
      {body}
    </button>
  ) : (
    <article className={baseClass}>{body}</article>
  )

  return tooltip ? (
    <Tooltip content={tooltip} className="w-full">
      {card}
    </Tooltip>
  ) : (
    card
  )
}

export function EmptyReport({
  message,
  icon = "document",
}: {
  message: string
  icon?: IconName
}) {
  return (
    <section className="rounded-xl border border-dashed border-border-strong bg-surface px-6 py-20 text-center">
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-subsurface text-text-muted">
        <NamedIcon name={icon} className="size-7" />
      </div>
      <div className="mt-4 font-heading text-base font-bold text-text-primary">
        Chưa có dữ liệu báo cáo
      </div>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-text-muted">
        {message}
      </p>
    </section>
  )
}

export function ReportPanel({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="admin-panel-elevate overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
        <div>
          <h2 className="heading-section text-text-primary">{title}</h2>
          {subtitle && (
            <p className="caption-meta mt-0.5 text-text-muted">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </section>
  )
}

export function ReportFilterBar({ children }: { children: ReactNode }) {
  return (
    <section className="admin-panel-elevate mb-6 rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
      {children}
    </section>
  )
}

export const FILTER_CONTROL =
  "h-10 w-full cursor-pointer rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary outline-none transition-[border-color,box-shadow] duration-150 hover:border-brand-primary/60 focus:border-brand-primary focus:ring-3 focus:ring-brand-primary/20"

export const FILTER_CONTROL_ERROR =
  "h-10 w-full cursor-pointer rounded-lg border border-critical bg-surface px-3 text-sm text-text-primary outline-none ring-3 ring-critical/15 transition-[border-color,box-shadow] duration-150"

export interface OutcomeSegmentItem {
  key: string
  label: string
  count: number
  stroke: string
  dotClass: string
}

const DONUT_RADIUS = 44
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS

export function OutcomeChart({
  segments,
  total,
}: {
  segments: OutcomeSegmentItem[]
  total: number
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null)
  const activeSegment = activeIdx !== null ? segments[activeIdx] : null

  const arcs = segments.reduce<
    Array<{ seg: OutcomeSegmentItem; length: number; dashOffset: number }>
  >((acc, seg) => {
    const length =
      total > 0 && seg.count > 0 ? (seg.count / total) * DONUT_CIRCUMFERENCE : 0
    const prev = acc[acc.length - 1]
    const dashOffset = prev ? prev.dashOffset - prev.length : 0
    acc.push({ seg, length, dashOffset })
    return acc
  }, [])

  return (
    <section className="admin-panel-elevate rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
      <h2 className="font-heading text-base font-semibold text-text-primary">
        Phân bổ kết luận điều trị
      </h2>
      <p className="mt-1 text-xs text-text-muted">
        Di chuột vào từng phân khúc hoặc chú thích để xem chi tiết
      </p>
      <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
        <div className="relative size-44 shrink-0">
          <svg
            viewBox="0 0 120 120"
            className="-rotate-90 overflow-visible"
            role="img"
            aria-label="Biểu đồ tròn phân bổ kết luận điều trị"
          >
            <circle
              cx="60"
              cy="60"
              r={DONUT_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="17"
              className="text-subsurface"
            />
            {arcs.map(({ seg, length, dashOffset }, idx) => {
              if (length <= 0) return null
              const isActive = activeIdx === idx
              const isDimmed = activeIdx !== null && activeIdx !== idx
              return (
                <circle
                  key={seg.key}
                  cx="60"
                  cy="60"
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke={seg.stroke}
                  strokeWidth={isActive ? 23 : 17}
                  strokeDasharray={`${length.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                  strokeDashoffset={dashOffset.toFixed(2)}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  className="cursor-pointer transition-all duration-200"
                  style={{
                    opacity: isDimmed ? 0.35 : 1,
                    filter: isActive
                      ? `drop-shadow(0 0 6px color-mix(in srgb, ${seg.stroke} 45%, transparent))`
                      : undefined,
                  }}
                />
              )
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <strong className="font-mono text-2xl font-bold tabular-nums text-text-primary transition-transform duration-200">
              {activeSegment
                ? formatIntegerVi(activeSegment.count)
                : formatIntegerVi(total)}
            </strong>
            <span className="text-xs font-medium text-text-muted">
              {activeSegment
                ? formatPercentVi(
                    total > 0 ? (activeSegment.count / total) * 100 : 0,
                  )
                : "Tổng cộng"}
            </span>
          </div>
        </div>

        <div className="w-full max-w-xs space-y-2 text-xs">
          {segments.map((seg, idx) => {
            const isActive = activeIdx === idx
            const pct = total > 0 ? (seg.count / total) * 100 : 0
            return (
              <button
                key={seg.key}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className={`grid w-full grid-cols-[auto_1fr_auto] items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-all duration-200 ${
                  isActive
                    ? "scale-[1.03] border-brand-primary/40 bg-brand-surface/70 shadow-clinical-xs"
                    : activeIdx !== null
                      ? "border-transparent opacity-60"
                      : "border-transparent hover:bg-canvas"
                }`}
              >
                <span
                  className={`size-2.5 rounded-full transition-transform duration-200 ${seg.dotClass} ${
                    isActive ? "scale-125" : ""
                  }`}
                />
                <span className="font-medium text-text-secondary">
                  {seg.label}
                </span>
                <strong className="font-mono tabular-nums text-text-primary">
                  {formatIntegerVi(seg.count)} · {formatPercentVi(pct)}
                </strong>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function BarList({
  title,
  subtitle,
  badge,
  rows,
}: {
  title: string
  subtitle: string
  badge?: string
  rows: Array<{ label: string; value: string; percent: number; color: string }>
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  return (
    <section className="admin-panel-elevate rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-text-primary">
            {title}
          </h2>
          <p className="mt-1 text-xs text-text-muted">{subtitle}</p>
        </div>
        {badge && (
          <span className="rounded-full border border-brand-primary/30 bg-brand-surface px-2.5 py-1 font-heading text-xs font-semibold text-brand-deep">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-6 space-y-2.5">
        {rows.map((row, index) => {
          const isHovered = hoveredIndex === index
          const isDimmed = hoveredIndex !== null && hoveredIndex !== index
          return (
            <div
              key={row.label}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
              className={`-mx-2 cursor-pointer rounded-xl border px-3 py-2.5 transition-all duration-200 ${
                isHovered
                  ? "scale-[1.02] border-brand-primary/35 bg-brand-surface/45 shadow-clinical-xs"
                  : isDimmed
                    ? "border-transparent opacity-65"
                    : "border-transparent hover:bg-canvas"
              }`}
            >
              <div className="mb-2 flex justify-between text-xs">
                <span
                  className={`font-heading font-semibold transition-colors ${
                    isHovered ? "text-brand-deep" : "text-text-secondary"
                  }`}
                >
                  {row.label}
                </span>
                <strong
                  className={`origin-right font-mono tabular-nums transition-transform duration-200 ${
                    isHovered
                      ? "scale-110 text-brand-deep"
                      : "text-text-primary"
                  }`}
                >
                  {row.value}
                </strong>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-subsurface">
                <div
                  className={`admin-bar-fill h-full rounded-full ${row.color} ${
                    isHovered ? "scale-y-125 brightness-110 shadow-sm" : ""
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, row.percent))}%`,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export const TH =
  "bg-subsurface border-b border-border-strong px-4 py-3 text-left font-heading text-xs font-semibold text-text-secondary first:pl-5 last:pr-5"
export const TD =
  "admin-cell-pop px-4 py-3.5 tabular-nums first:pl-5 last:pr-5"
export const TR_HOVER =
  "admin-table-row border-t border-border-subtle text-sm text-text-secondary"
