import {
  AI_REPORT_MAX_MONTHS_COUNT,
  AI_REPORT_MAX_TOP_DISEASES,
  AI_REPORT_MIN_MONTHS_COUNT,
  AI_REPORT_MIN_TOP_DISEASES,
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
}: AiReportControlsProps) {
  return (
    <ReportFilterBar>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="ai-report-month"
            className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
          >
            Tháng đánh giá (T)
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

        <div>
          <label
            htmlFor="ai-report-months-count"
            className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
          >
            Số tháng so sánh (T..T-n)
          </label>
          <select
            id="ai-report-months-count"
            value={monthsCount}
            onChange={(e) => onChangeMonthsCount(Number(e.target.value))}
            className={FILTER_CONTROL}
          >
            {Array.from(
              {
                length:
                  AI_REPORT_MAX_MONTHS_COUNT - AI_REPORT_MIN_MONTHS_COUNT + 1,
              },
              (_, i) => AI_REPORT_MIN_MONTHS_COUNT + i,
            ).map((n) => (
              <option key={n} value={n}>
                {n} tháng{n === 3 ? " (mặc định)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="ai-report-top-diseases"
            className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
          >
            Số bệnh lý ICD-10 hàng đầu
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
                Top {n} bệnh{n === 5 ? " (mặc định)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={onToggleAdvancedCompare}
            className="h-10 w-full cursor-pointer rounded-lg border border-border-strong bg-subsurface/60 px-3 text-left font-heading text-xs font-semibold text-text-secondary transition-colors hover:border-brand-primary/50 hover:text-brand-deep"
          >
            {showAdvancedCompare
              ? "Ẩn đối chiếu kỳ phụ"
              : "+ Đối chiếu kỳ phụ (tùy chọn)"}
          </button>
        </div>
      </div>

      {showAdvancedCompare && (
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="ai-report-compare-month"
              className="mb-1.5 block font-heading text-xs font-semibold text-text-secondary"
            >
              Tháng đối chiếu phụ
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
              Số tháng kỳ đối chiếu phụ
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
      )}
    </ReportFilterBar>
  );
}
