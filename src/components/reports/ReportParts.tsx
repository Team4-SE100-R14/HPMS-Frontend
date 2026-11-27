import { useState, type ReactNode } from "react"
import Button from "@/components/ui/Button"
import NamedIcon, { type IconName } from "@/components/ui/NamedIcon"
import Tooltip from "@/components/ui/Tooltip"

export type ReportState = "data" | "error" | "empty"
export type ReportKpiTone = "default" | "green" | "blue" | "gray" | "red" | "amber"

export function ReportHeading({
  title,
  description,
  code,
  onExport,
}: {
  title: string
  description: string
  code: string
  onExport: () => void
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
      <div>
        <div className="mb-2 inline-flex items-center rounded-xs border border-brand-primary/30 bg-brand-surface px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide text-brand-deep">
          {code}
        </div>
        <h1 className="font-heading text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-text-muted">
          {description}
        </p>
      </div>
      <Button
        variant="secondary"
        className="inline-flex items-center gap-2 transition-transform duration-150 hover:-translate-y-0.5"
        onClick={onExport}
      >
        <NamedIcon name="download" className="size-4" />
        Xuất báo cáo (CSV)
      </Button>
    </div>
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

const PYRAMID_ROWS = [
  {
    age: "Trên 65",
    male: { count: 15, width: "w-[72%]", pct: "40,5%" },
    female: { count: 20, width: "w-[86%]", pct: "54,1%" },
    other: { count: 2, width: "w-[5%]", pct: "5,4%" },
  },
  {
    age: "46 – 65",
    male: { count: 198, width: "w-[88%]", pct: "44,8%" },
    female: { count: 236, width: "w-full", pct: "53,4%" },
    other: { count: 8, width: "w-[7%]", pct: "1,8%" },
  },
  {
    age: "26 – 45",
    male: { count: 226, width: "w-[68%]", pct: "45,9%" },
    female: { count: 259, width: "w-[77%]", pct: "52,6%" },
    other: { count: 7, width: "w-[6%]", pct: "1,4%" },
  },
  {
    age: "0 – 25",
    male: { count: 128, width: "w-[47%]", pct: "46,2%" },
    female: { count: 145, width: "w-[51%]", pct: "52,3%" },
    other: { count: 4, width: "w-[4%]", pct: "1,4%" },
  },
] as const

type PyramidHover = {
  age: string
  group: "Nam" | "Nữ" | "Khác"
  count: number
  pct: string
}

export function PatientPyramid() {
  const [hovered, setHovered] = useState<PyramidHover | null>(null)

  return (
    <section className="admin-panel-elevate rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-text-primary">
            Cơ cấu tuổi và giới tính
          </h2>
          <p className="mt-1 text-xs text-text-muted">
            {hovered ? (
              <span className="font-semibold text-brand-deep">
                Nhóm {hovered.age} · {hovered.group}:{" "}
                <strong className="font-mono">{hovered.count}</strong> BN (
                {hovered.pct})
              </span>
            ) : (
              "Di chuột lên từng thanh để xem chi tiết · Đơn vị: người bệnh"
            )}
          </p>
        </div>
        <div className="flex gap-3 font-heading text-xs font-semibold text-text-secondary">
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-brand-primary" />
            Nam
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-bed-occupied-border" />
            Nữ
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-sptt-yellow-border" />
            Khác
          </span>
        </div>
      </div>

      <div className="mt-6 space-y-3.5">
        {PYRAMID_ROWS.map((row) => {
          const rowActive = hovered?.age === row.age
          return (
            <div
              key={row.age}
              className={`grid grid-cols-[1fr_64px_1fr] items-center gap-2 rounded-lg px-1.5 py-1 transition-colors duration-150 ${
                rowActive ? "bg-brand-surface/55" : ""
              }`}
            >
              <div className="flex h-8 items-center justify-end rounded-l bg-subsurface pr-1">
                <button
                  type="button"
                  title={`${row.age} · Nam: ${row.male.count} (${row.male.pct})`}
                  onMouseEnter={() =>
                    setHovered({
                      age: row.age,
                      group: "Nam",
                      count: row.male.count,
                      pct: row.male.pct,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                  className={`h-4 origin-right rounded-l bg-brand-primary transition-all duration-200 ${row.male.width} ${
                    hovered?.age === row.age && hovered.group === "Nam"
                      ? "z-10 scale-x-[1.04] scale-y-125 brightness-110 shadow-md"
                      : hovered
                        ? "opacity-65"
                        : "hover:brightness-110"
                  }`}
                />
              </div>
              <div
                className={`text-center font-mono text-xs font-semibold tabular-nums transition-transform duration-150 ${
                  rowActive
                    ? "scale-110 text-brand-deep"
                    : "text-text-muted"
                }`}
              >
                {row.age}
              </div>
              <div className="flex h-8 items-center gap-1 rounded-r bg-subsurface pl-1">
                <button
                  type="button"
                  title={`${row.age} · Nữ: ${row.female.count} (${row.female.pct})`}
                  onMouseEnter={() =>
                    setHovered({
                      age: row.age,
                      group: "Nữ",
                      count: row.female.count,
                      pct: row.female.pct,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                  className={`h-4 origin-left rounded-r bg-bed-occupied-border transition-all duration-200 ${row.female.width} ${
                    hovered?.age === row.age && hovered.group === "Nữ"
                      ? "z-10 scale-x-[1.04] scale-y-125 brightness-110 shadow-md"
                      : hovered
                        ? "opacity-65"
                        : "hover:brightness-110"
                  }`}
                />
                <button
                  type="button"
                  title={`${row.age} · Khác: ${row.other.count} (${row.other.pct})`}
                  onMouseEnter={() =>
                    setHovered({
                      age: row.age,
                      group: "Khác",
                      count: row.other.count,
                      pct: row.other.pct,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                  className={`h-4 origin-left rounded-xs bg-sptt-yellow-border transition-all duration-200 ${row.other.width} ${
                    hovered?.age === row.age && hovered.group === "Khác"
                      ? "z-10 scale-x-125 scale-y-125 brightness-110 shadow-md"
                      : hovered
                        ? "opacity-65"
                        : "hover:brightness-110"
                  }`}
                />
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-5 flex justify-between border-t border-border-subtle pt-3 font-mono text-xs font-medium tabular-nums text-text-muted">
        <span>400</span>
        <span>200</span>
        <span>0</span>
        <span>200</span>
        <span>400</span>
      </div>
    </section>
  )
}

const OUTCOME_SEGMENTS = [
  {
    label: "Khám xong, cho về kê đơn",
    countText: "860",
    pctText: "68,9%",
    valueText: "860 · 68,9%",
    stroke: "var(--color-cta)",
    dotClass: "bg-cta",
    dashArray: "190 277",
    dashOffset: "0",
  },
  {
    label: "Chỉ định nhập viện",
    countText: "312",
    pctText: "25,0%",
    valueText: "312 · 25,0%",
    stroke: "var(--color-brand-primary)",
    dotClass: "bg-brand-primary",
    dashArray: "69 277",
    dashOffset: "-190",
  },
  {
    label: "Chuyển viện",
    countText: "76",
    pctText: "6,1%",
    valueText: "76 · 6,1%",
    stroke: "var(--color-sptt-yellow-border)",
    dotClass: "bg-sptt-yellow-border",
    dashArray: "18 277",
    dashOffset: "-259",
  },
] as const

export function OutcomeChart() {
  const [activeIdx, setActiveIdx] = useState<number | null>(null)
  const activeSegment = activeIdx !== null ? OUTCOME_SEGMENTS[activeIdx] : null

  return (
    <section className="admin-panel-elevate rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
      <h2 className="font-heading text-base font-semibold text-text-primary">
        Phân bổ kết luận điều trị
      </h2>
      <p className="mt-1 text-xs text-text-muted">
        Di chuột vào từng phân khúc hoặc chú thích để phóng đại chi tiết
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
              r="44"
              fill="none"
              stroke="currentColor"
              strokeWidth="17"
              className="text-subsurface"
            />
            {OUTCOME_SEGMENTS.map((seg, idx) => {
              const isActive = activeIdx === idx
              const isDimmed = activeIdx !== null && activeIdx !== idx
              return (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r="44"
                  fill="none"
                  stroke={seg.stroke}
                  strokeWidth={isActive ? 23 : 17}
                  strokeDasharray={seg.dashArray}
                  strokeDashoffset={seg.dashOffset}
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
              {activeSegment ? activeSegment.countText : "1.248"}
            </strong>
            <span className="text-xs font-medium text-text-muted">
              {activeSegment ? activeSegment.pctText : "Tổng cộng"}
            </span>
          </div>
        </div>

        <div className="w-full max-w-xs space-y-2 text-xs">
          {OUTCOME_SEGMENTS.map((seg, idx) => {
            const isActive = activeIdx === idx
            return (
              <button
                key={seg.label}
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
                  {seg.valueText}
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
