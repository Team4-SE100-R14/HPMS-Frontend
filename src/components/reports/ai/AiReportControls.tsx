import { Info } from "@/components/ui/Icon";
import {
  AI_REPORT_MAX_MONTHS_COUNT,
  AI_REPORT_MAX_TOP_DISEASES,
  AI_REPORT_MIN_MONTHS_COUNT,
  AI_REPORT_MIN_TOP_DISEASES,
  formatMonthLabelVi,
} from "@/services/aiReportService";
import { FILTER_CONTROL, ReportFilterBar } from "../ReportParts";

interface AiReportControlsProps {
  currentMonth: string;
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  monthsCount: number;
  onChangeMonthsCount: (count: number) => void;
  topDiseases: number;
  onChangeTopDiseases: (count: number) => void;
  showAdvancedCompare: boolean;
  onToggleAdvancedCompare: () => void;
  compareMonth: string;
  onChangeCompareMonth: (month: string) => void;
  compareMonthsCount: number;
  onChangeCompareMonthsCount: (count: number) => void;
  displayedComparisonPeriod?: string | null;
}

const WINDOW_PRESETS = [1, 3, 6, 12] as const;

function shiftMonth(ym: string, deltaMonths: number): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatRangePreview(endMonth: string, count: number): string {
  if (!/^\d{4}-\d{2}$/.test(endMonth)) return endMonth;
  if (count <= 1) return formatMonthLabelVi(endMonth);
  const startMonth = shiftMonth(endMonth, -(count - 1));
  return `${formatMonthLabelVi(startMonth)} – ${formatMonthLabelVi(endMonth)}`;
}

function formatIsoRange(endMonth: string, count: number): string {
  if (!/^\d{4}-\d{2}$/.test(endMonth)) return endMonth;
  if (count <= 1) return endMonth;
  return `${shiftMonth(endMonth, -(count - 1))}..${endMonth}`;
}

export default function AiReportControls({
  currentMonth,
  selectedMonth,
  onSelectMonth,
  monthsCount,
  onChangeMonthsCount,
  topDiseases,
  onChangeTopDiseases,
  showAdvancedCompare,
  onToggleAdvancedCompare,
  compareMonth,
  onChangeCompareMonth,
  compareMonthsCount,
  onChangeCompareMonthsCount,
  displayedComparisonPeriod,
}: AiReportControlsProps) {
  const primaryRangeLabel = formatRangePreview(selectedMonth, monthsCount);
  const primaryIsoRange = formatIsoRange(selectedMonth, monthsCount);
  const secondaryRangeLabel = compareMonth
    ? formatRangePreview(compareMonth, compareMonthsCount)
    : null;
  const comparisonMismatch =
    Boolean(displayedComparisonPeriod) &&
    !displayedComparisonPeriod!.includes(primaryIsoRange);

  return (
    <ReportFilterBar>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label
              htmlFor="ai-report-month"
              className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
            >
              Tháng báo cáo chính
            </label>
            <input
              id="ai-report-month"
              type="month"
              max={currentMonth}
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) onSelectMonth(e.target.value);
              }}
              className={FILTER_CONTROL}
            />
          </div>

          <div className="lg:col-span-4">
            <span className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary">
              Khung thời gian phân tích
            </span>
            <div
              role="group"
              aria-label="Chọn số tháng phân tích"
              className="grid grid-cols-4 gap-1 rounded-lg border border-border-subtle bg-subsurface p-1"
            >
              {WINDOW_PRESETS.map((preset) => {
                const active = monthsCount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeMonthsCount(preset)}
                    className={`h-8 cursor-pointer rounded-md text-xs font-bold transition-colors ${
                      active
                        ? "bg-surface text-brand-deep shadow-clinical-xs"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {preset}T
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="ai-report-top-diseases"
              className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
            >
              Top ICD-10
            </label>
            <select
              id="ai-report-top-diseases"
              value={topDiseases}
              onChange={(e) => onChangeTopDiseases(Number(e.target.value))}
              className={FILTER_CONTROL}
            >
              {Array.from(
                {
                  length:
                    AI_REPORT_MAX_TOP_DISEASES - AI_REPORT_MIN_TOP_DISEASES + 1,
                },
                (_, i) => AI_REPORT_MIN_TOP_DISEASES + i,
              ).map((n) => (
                <option key={n} value={n}>
                  Top {n}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end lg:col-span-3">
            <button
              type="button"
              onClick={onToggleAdvancedCompare}
              className={`h-10 w-full cursor-pointer rounded-lg border px-3 text-center font-heading text-xs font-semibold transition-colors ${
                showAdvancedCompare
                  ? "border-brand-primary bg-brand-surface text-brand-deep"
                  : "border-border-strong bg-subsurface/60 text-text-secondary hover:border-brand-primary/50 hover:text-brand-deep"
              }`}
            >
              {showAdvancedCompare
                ? "Ẩn so sánh kỳ phụ"
                : "+ So sánh 2 kỳ (tùy chọn)"}
            </button>
          </div>
        </div>

        {/* Live computed range preview chips */}
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-subsurface/50 px-3.5 py-2 text-xs">
          <span className="font-semibold text-text-secondary">Kỳ A (chính):</span>
          <span className="rounded-full bg-brand-surface px-2.5 py-0.5 font-mono font-semibold text-brand-deep">
            {primaryRangeLabel} ({monthsCount} tháng)
          </span>
          {showAdvancedCompare && secondaryRangeLabel && (
            <>
              <span className="text-text-muted">vs</span>
              <span className="font-semibold text-text-secondary">Kỳ B:</span>
              <span className="rounded-full border border-border-strong bg-surface px-2.5 py-0.5 font-mono font-semibold text-text-primary">
                {secondaryRangeLabel} ({compareMonthsCount} tháng)
              </span>
            </>
          )}
        </div>

        {comparisonMismatch && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning"
          >
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Báo cáo AI đang hiển thị được tạo cho kỳ{" "}
              <strong className="font-mono">{displayedComparisonPeriod}</strong>{" "}
              (khác với khung {monthsCount} tháng bạn đang chọn). Bấm{" "}
              <strong>Tạo báo cáo AI</strong> nếu muốn phân tích lại theo khung mới.
            </span>
          </div>
        )}

        {showAdvancedCompare && (
          <div className="space-y-3 border-t border-border-subtle pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-text-secondary">
                Chọn nhanh Kỳ B:
              </span>
              <button
                type="button"
                onClick={() => {
                  onChangeCompareMonth(shiftMonth(selectedMonth, -monthsCount));
                  onChangeCompareMonthsCount(monthsCount);
                }}
                className="cursor-pointer rounded-full border border-border-strong bg-surface px-3 py-1 text-xs font-medium text-text-secondary hover:border-brand-primary hover:text-brand-deep"
              >
                {monthsCount} tháng liền trước
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeCompareMonth(shiftMonth(selectedMonth, -12));
                  onChangeCompareMonthsCount(monthsCount);
                }}
                className="cursor-pointer rounded-full border border-border-strong bg-surface px-3 py-1 text-xs font-medium text-text-secondary hover:border-brand-primary hover:text-brand-deep"
              >
                Cùng kỳ năm trước
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="ai-report-compare-month"
                  className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
                >
                  Tháng kết thúc Kỳ B
                </label>
                <input
                  id="ai-report-compare-month"
                  type="month"
                  max={currentMonth}
                  value={compareMonth}
                  onChange={(e) => onChangeCompareMonth(e.target.value)}
                  className={FILTER_CONTROL}
                />
              </div>

              <div>
                <label
                  htmlFor="ai-report-compare-count"
                  className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
                >
                  Độ dài Kỳ B
                </label>
                <select
                  id="ai-report-compare-count"
                  value={compareMonthsCount}
                  onChange={(e) =>
                    onChangeCompareMonthsCount(Number(e.target.value))
                  }
                  className={FILTER_CONTROL}
                >
                  {Array.from(
                    {
                      length:
                        AI_REPORT_MAX_MONTHS_COUNT -
                        AI_REPORT_MIN_MONTHS_COUNT +
                        1,
                    },
                    (_, i) => AI_REPORT_MIN_MONTHS_COUNT + i,
                  ).map((n) => (
                    <option key={n} value={n}>
                      {n} tháng
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>
    </ReportFilterBar>
  );
}
