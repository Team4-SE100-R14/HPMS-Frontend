import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Info } from "@/components/ui/Icon";
import type { VitalSignPoint } from "@/utils/clinicalWorkflow";

type TimeRange = "monthly" | "quarterly" | "annual" | "all";
type MetricKey = "bp" | "heartRate" | "temperature" | "spo2";

const RANGE_LABELS: Array<{ key: TimeRange; label: string; days: number | null }> = [
  { key: "monthly", label: "Tháng (30 ngày)", days: 30 },
  { key: "quarterly", label: "Quý (90 ngày)", days: 90 },
  { key: "annual", label: "Năm (12 tháng)", days: 365 },
  { key: "all", label: "Tất cả", days: null },
];

const METRIC_META: Record<
  MetricKey,
  { label: string; unit: string; safeText: string; domainMin: number; domainMax: number; safeLow: number; safeHigh: number }
> = {
  bp: {
    label: "Huyết áp",
    unit: "mmHg",
    safeText: "Ngưỡng mục tiêu: 90–139 / 60–89 mmHg",
    domainMin: 50,
    domainMax: 180,
    safeLow: 90,
    safeHigh: 140,
  },
  heartRate: {
    label: "Mạch",
    unit: "lần/phút",
    safeText: "Bình thường: 60–100 lần/phút",
    domainMin: 40,
    domainMax: 130,
    safeLow: 60,
    safeHigh: 100,
  },
  temperature: {
    label: "Nhiệt độ",
    unit: "°C",
    safeText: "Bình thường: 36.1–37.4 °C",
    domainMin: 35,
    domainMax: 40.5,
    safeLow: 36.1,
    safeHigh: 37.5,
  },
  spo2: {
    label: "SpO2",
    unit: "%",
    safeText: "Bình thường: >= 95%",
    domainMin: 88,
    domainMax: 100,
    safeLow: 95,
    safeHigh: 100,
  },
};

export default function LongitudinalVitalsPanel({
  points,
  patientName,
}: {
  points: VitalSignPoint[];
  patientName: string;
}) {
  const [range, setRange] = useState<TimeRange>("annual");
  const [metric, setMetric] = useState<MetricKey>("bp");

  const sortedPoints = useMemo(
    () =>
      [...points].sort((a, b) => a.isoDate.localeCompare(b.isoDate)),
    [points],
  );

  const filteredPoints = useMemo(() => {
    const selectedRange = RANGE_LABELS.find((item) => item.key === range);
    if (!selectedRange?.days || sortedPoints.length === 0) {
      return sortedPoints;
    }
    const anchorMs = Math.max(
      ...sortedPoints.map((item) => Date.parse(item.isoDate)),
    );
    if (!Number.isFinite(anchorMs)) return sortedPoints;
    const cutoffMs = anchorMs - selectedRange.days * 86_400_000;
    return sortedPoints.filter((item) => {
      const ms = Date.parse(item.isoDate);
      return Number.isFinite(ms) ? ms >= cutoffMs : true;
    });
  }, [range, sortedPoints]);

  const meta = METRIC_META[metric];
  const alertPoints = useMemo(
    () => filteredPoints.filter((point) => Boolean(point.alert)),
    [filteredPoints],
  );

  const width = 680;
  const height = 220;
  const pad = { top: 20, right: 24, bottom: 34, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yFor = (val: number) => {
    const clamped = Math.min(meta.domainMax, Math.max(meta.domainMin, val));
    const ratio =
      (clamped - meta.domainMin) / (meta.domainMax - meta.domainMin);
    return pad.top + plotH - ratio * plotH;
  };

  const xFor = (index: number, count: number) => {
    if (count <= 1) return pad.left + plotW / 2;
    return pad.left + (index / (count - 1)) * plotW;
  };

  const primaryPath =
    filteredPoints.length < 2
      ? ""
      : filteredPoints
          .map((point, index) => {
            const value =
              metric === "bp"
                ? point.systolic
                : metric === "heartRate"
                  ? point.heartRate
                  : metric === "temperature"
                    ? point.temperature
                    : point.spo2;
            return `${index === 0 ? "M" : "L"}${xFor(index, filteredPoints.length).toFixed(1)},${yFor(value).toFixed(1)}`;
          })
          .join(" ");

  const diastolicPath =
    metric !== "bp" || filteredPoints.length < 2
      ? ""
      : filteredPoints
          .map(
            (point, index) =>
              `${index === 0 ? "M" : "L"}${xFor(index, filteredPoints.length).toFixed(1)},${yFor(point.diastolic).toFixed(1)}`,
          )
          .join(" ");

  const yTicks = useMemo(() => {
    const steps = 4;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const value =
        meta.domainMin + ((meta.domainMax - meta.domainMin) / steps) * i;
      return metric === "temperature"
        ? Number(value.toFixed(1))
        : Math.round(value);
    });
  }, [meta.domainMax, meta.domainMin, metric]);

  const safeTop = yFor(meta.safeHigh);
  const safeBottom = yFor(meta.safeLow);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-canvas p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(METRIC_META) as MetricKey[]).map((key) => {
            const active = metric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-brand-primary text-surface"
                    : "border border-border-subtle bg-surface text-text-secondary hover:bg-subsurface"
                }`}
              >
                {METRIC_META[key].label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGE_LABELS.map((item) => {
            const active = range === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setRange(item.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-brand-surface text-brand-deep ring-1 ring-brand-primary/40"
                    : "text-text-muted hover:bg-surface hover:text-text-primary"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredPoints.length < 2 ? (
        <div className="rounded-xl border border-info/25 bg-info-bg/50 p-5">
          <div className="flex items-start gap-3 text-info">
            <Info aria-hidden="true" strokeWidth={1.75} className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <div className="text-sm font-semibold">
                Chưa đủ dữ liệu để dựng biểu đồ diễn tiến ({filteredPoints.length}/2 lần đo)
              </div>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                Theo quy chuẩn RPT-04, cần tối thiểu 2 phiếu sinh hiệu trong cửa sổ thời gian đã chọn cho {patientName}. Hãy thử mở rộng sang &ldquo;Năm&rdquo; hoặc &ldquo;Tất cả&rdquo;.
              </p>
            </div>
          </div>
          {filteredPoints.length === 1 && (
            <div className="mt-4 grid gap-3 rounded-lg border border-border-subtle bg-surface p-4 text-xs sm:grid-cols-5">
              <div>
                <div className="text-text-muted">Ngày đo</div>
                <div className="mt-0.5 font-mono font-semibold text-text-primary">
                  {filteredPoints[0].date}
                </div>
              </div>
              <div>
                <div className="text-text-muted">Huyết áp</div>
                <div className="mt-0.5 font-mono font-semibold text-text-primary">
                  {filteredPoints[0].systolic}/{filteredPoints[0].diastolic} mmHg
                </div>
              </div>
              <div>
                <div className="text-text-muted">Mạch</div>
                <div className="mt-0.5 font-mono font-semibold text-text-primary">
                  {filteredPoints[0].heartRate} l/p
                </div>
              </div>
              <div>
                <div className="text-text-muted">Nhiệt độ</div>
                <div className="mt-0.5 font-mono font-semibold text-text-primary">
                  {filteredPoints[0].temperature} °C
                </div>
              </div>
              <div>
                <div className="text-text-muted">SpO2</div>
                <div className="mt-0.5 font-mono font-semibold text-text-primary">
                  {filteredPoints[0].spo2}%
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Activity aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 text-brand-deep" />
              <span>
                Xu hướng {meta.label} ({meta.unit})
              </span>
            </div>
            <span className="text-xs text-text-muted">{meta.safeText}</span>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-56 w-full select-none"
            role="img"
            aria-label={`Biểu đồ diễn tiến ${meta.label} của ${patientName}`}
          >
            <rect
              x={pad.left}
              y={Math.min(safeTop, safeBottom)}
              width={plotW}
              height={Math.max(4, Math.abs(safeBottom - safeTop))}
              fill="currentColor"
              className="text-normal/10"
            />
            {yTicks.map((tick) => {
              const y = yFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-border-subtle"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-text-muted font-mono text-[10px]"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {diastolicPath && (
              <path
                d={diastolicPath}
                fill="none"
                stroke="var(--color-brand-secondary)"
                strokeWidth={2}
                strokeDasharray="5 4"
              />
            )}
            <path
              d={primaryPath}
              fill="none"
              stroke="var(--color-brand-deep)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {filteredPoints.map((point, index) => {
              const cx = xFor(index, filteredPoints.length);
              const primaryVal =
                metric === "bp"
                  ? point.systolic
                  : metric === "heartRate"
                    ? point.heartRate
                    : metric === "temperature"
                      ? point.temperature
                      : point.spo2;
              const cy = yFor(primaryVal);
              const hasAlert = Boolean(point.alert);

              return (
                <g key={point.id}>
                  {metric === "bp" && (
                    <circle
                      cx={cx}
                      cy={yFor(point.diastolic)}
                      r={3.5}
                      fill="var(--color-brand-secondary)"
                      stroke="var(--color-surface)"
                      strokeWidth={1.5}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={hasAlert ? 5.5 : 4}
                    fill={hasAlert ? "var(--color-critical)" : "var(--color-brand-deep)"}
                    stroke="var(--color-surface)"
                    strokeWidth={1.75}
                  />
                  <text
                    x={cx}
                    y={cy - 10}
                    textAnchor="middle"
                    className={`font-mono text-[10px] font-semibold ${
                      hasAlert ? "fill-critical" : "fill-text-primary"
                    }`}
                  >
                    {metric === "bp"
                      ? `${point.systolic}/${point.diastolic}`
                      : primaryVal}
                  </text>
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-text-muted font-mono text-[10px]"
                  >
                    {point.date}
                  </text>
                </g>
              );
            })}
          </svg>

          {metric === "bp" && (
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-brand-deep" />
                Tâm thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-brand-secondary" />
                Tâm trương
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-critical" />
                Điểm có cảnh báo y tế
              </span>
            </div>
          )}
        </div>
      )}

      {alertPoints.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
            Cảnh báo y tế được ghi nhận ({alertPoints.length})
          </div>
          {alertPoints.map((point) => (
            <div
              key={point.id}
              className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-xs text-warning"
            >
              <AlertTriangle aria-hidden="true" strokeWidth={1.75} className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-mono font-bold">{point.date}:</span>{" "}
                <span className="font-medium">{point.alert}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
