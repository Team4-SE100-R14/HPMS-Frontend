import Button from "@/components/ui/Button"
import { formatMonitoringShortTime } from "@/services/monitoringService"
import type { VitalSignsResponse } from "@/types/monitoring"

interface ChartMetricDef {
  key: keyof Pick<
    VitalSignsResponse,
    "pulseRate" | "systolicBp" | "temperature" | "spo2" | "respiratoryRate"
  >
  label: string
  unit: string
  color: string
  badgeClass: string
  min: number
  max: number
}

const CHART_METRICS: readonly ChartMetricDef[] = [
  {
    key: "pulseRate",
    label: "Mạch",
    unit: "lần/phút",
    color: "#0891B2",
    badgeClass: "bg-[#0891B2]",
    min: 40,
    max: 160,
  },
  {
    key: "systolicBp",
    label: "HA tâm thu",
    unit: "mmHg",
    color: "#4F46E5",
    badgeClass: "bg-[#4F46E5]",
    min: 70,
    max: 200,
  },
  {
    key: "temperature",
    label: "Nhiệt độ",
    unit: "°C",
    color: "#D97706",
    badgeClass: "bg-[#D97706]",
    min: 35,
    max: 41,
  },
  {
    key: "spo2",
    label: "SpO2",
    unit: "%",
    color: "#059669",
    badgeClass: "bg-[#059669]",
    min: 80,
    max: 100,
  },
  {
    key: "respiratoryRate",
    label: "Nhịp thở",
    unit: "lần/phút",
    color: "#E11D48",
    badgeClass: "bg-[#E11D48]",
    min: 8,
    max: 36,
  },
]

function normalizeToY(value: number, min: number, max: number): number {
  const ratio = (value - min) / Math.max(1, max - min)
  const clamped = Math.min(1, Math.max(0, ratio))
  return Number((148 - clamped * 124).toFixed(1))
}

function formatMetricPointValue(
  key: ChartMetricDef["key"],
  value: number,
  unit: string,
): string {
  const formatted =
    key === "temperature" ? value.toFixed(1).replace(".", ",") : String(value)
  return `${formatted} ${unit}`
}

export default function VitalChart({
  records = [],
  loading = false,
  error = null,
  onRetry,
}: {
  records?: VitalSignsResponse[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}) {
  const validRecords = [...records]
    .filter((item) => !item.voided)
    .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
    .slice(-12)

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-heading text-base font-semibold text-text-primary">
            Xu hướng sinh hiệu gần nhất
          </h2>
          <p className="mt-1 text-xs text-text-muted">
            Tổng hợp các phiếu đo hợp lệ theo thời gian đo thực tế (tối đa 12 lần gần nhất)
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {CHART_METRICS.map((metric) => (
            <div
              className="flex items-center gap-1.5 font-heading text-xs font-semibold text-text-secondary"
              key={metric.key}
            >
              <span className={`size-2.5 rounded-full ${metric.badgeClass}`} />
              {metric.label}
            </div>
          ))}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-5 flex flex-col items-center justify-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-700"
        >
          <p>{error}</p>
          {onRetry && (
            <Button variant="secondary" onClick={onRetry}>
              Thử tải lại
            </Button>
          )}
        </div>
      ) : loading ? (
        <div className="mt-5 flex h-44 items-center justify-center rounded-lg border border-border-subtle bg-canvas text-sm text-text-muted">
          Đang tải dữ liệu xu hướng sinh hiệu...
        </div>
      ) : validRecords.length === 0 ? (
        <div className="mt-5 flex h-44 items-center justify-center rounded-lg border border-dashed border-border-subtle bg-canvas px-4 text-center text-sm text-text-muted">
          Chưa có dữ liệu sinh hiệu hợp lệ để vẽ xu hướng.
        </div>
      ) : (
        <div className="mt-5">
          {validRecords.length === 1 && (
            <p className="mb-3 rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-text-muted">
              Cần ít nhất 2 phiếu sinh hiệu hợp lệ để nối đường xu hướng; hiện đang hiển thị điểm đo gần nhất.
            </p>
          )}
          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 720 185"
              className="h-44 w-full min-w-[620px]"
              role="img"
              aria-label="Biểu đồ xu hướng mạch, huyết áp tâm thu, nhiệt độ, SpO2 và nhịp thở"
            >
              <rect
                x="45"
                y="16"
                width="655"
                height="20"
                fill="rgba(220, 38, 38, 0.05)"
              />
              <rect
                x="45"
                y="132"
                width="655"
                height="22"
                fill="rgba(217, 119, 6, 0.05)"
              />

              {[24, 62, 100, 138].map((y) => (
                <line
                  key={y}
                  x1="45"
                  x2="700"
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-border-subtle"
                />
              ))}

              {CHART_METRICS.map((metric) => {
                const coords: { x: number; y: number; value: number; label: string }[] =
                  []
                validRecords.forEach((record, index) => {
                  const rawVal: unknown = record[metric.key]
                  const val =
                    typeof rawVal === "number"
                      ? rawVal
                      : typeof rawVal === "string" && rawVal.trim() !== ""
                        ? Number(rawVal)
                        : Number.NaN
                  if (!Number.isFinite(val)) return
                  const x =
                    validRecords.length === 1
                      ? 372
                      : Number(
                          (58 + (index / (validRecords.length - 1)) * 630).toFixed(1),
                        )
                  const y = normalizeToY(val, metric.min, metric.max)
                  coords.push({
                    x,
                    y,
                    value: val,
                    label: `${metric.label}: ${formatMetricPointValue(metric.key, val, metric.unit)} (${formatMonitoringShortTime(record.measuredAt)})`,
                  })
                })

                if (coords.length === 0) return null
                const polylinePoints = coords.map((pt) => `${pt.x},${pt.y}`).join(" ")

                return (
                  <g key={metric.key}>
                    {coords.length >= 2 && (
                      <polyline
                        points={polylinePoints}
                        fill="none"
                        stroke={metric.color}
                        strokeWidth="2"
                      />
                    )}
                    {coords.map((pt, idx) => (
                      <circle
                        key={`${metric.key}-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r="3.5"
                        fill="#FFFFFF"
                        stroke={metric.color}
                        strokeWidth="2"
                      >
                        <title>{pt.label}</title>
                      </circle>
                    ))}
                  </g>
                )
              })}

              {validRecords.map((record, index) => {
                const x =
                  validRecords.length === 1
                    ? 372
                    : 58 + (index / (validRecords.length - 1)) * 630
                return (
                  <text
                    key={record.vitalsId}
                    x={x}
                    y="174"
                    textAnchor="middle"
                    className="fill-text-muted font-mono text-[10px] font-medium"
                  >
                    {formatMonitoringShortTime(record.measuredAt)}
                  </text>
                )
              })}
            </svg>
          </div>
        </div>
      )}
    </section>
  )
}
