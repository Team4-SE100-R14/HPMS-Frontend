import Button from "@/components/ui/Button";
import {
  AI_REPORT_HISTORY_MONTH_COUNT,
  type AiReportHistoryEntry,
} from "@/hooks/useAiReport";
import { formatMonthLabelVi } from "@/services/aiReportService";
import { formatAuditTimestamp } from "@/utils/reports";
import { ReportPanel, TD, TH, TR_HOVER } from "../ReportParts";
import { StatusIcon } from "./aiReportStatus";
import { getFactCheckStatusMeta } from "./aiReportStatusMeta";

interface AiReportHistoryTableProps {
  history: AiReportHistoryEntry[];
  loading: boolean;
  error?: string | null;
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  onRetry?: () => void;
}

export default function AiReportHistoryTable({
  history,
  loading,
  error = null,
  selectedMonth,
  onSelectMonth,
  onRetry,
}: AiReportHistoryTableProps) {
  const hasRowError = history.some((entry) => Boolean(entry.error));

  return (
    <ReportPanel
      title="Lịch sử báo cáo AI"
      subtitle={`${AI_REPORT_HISTORY_MONTH_COUNT} tháng gần nhất. Chọn một tháng để xem chi tiết.`}
      actions={
        !loading && !error && hasRowError && onRetry ? (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Thử tải lại
          </Button>
        ) : undefined
      }
    >
      {loading ? (
        <div className="px-5 py-8 text-center text-sm text-text-muted">
          Đang tải lịch sử báo cáo các tháng...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="px-5 py-6 text-center text-sm text-sptt-red"
        >
          <p className="font-medium">{error}</p>
          {onRetry && (
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              onClick={onRetry}
            >
              Thử tải lại
            </Button>
          )}
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-subsurface">
              {[
                "Tháng báo cáo",
                "Trạng thái Fact-check",
                "Kỳ so sánh",
                "Thời điểm tạo",
                "Kênh đã gửi",
                "Thao tác",
              ].map((h) => (
                <th key={h} className={TH}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.map((entry) => {
              const isSelected = entry.month === selectedMonth;
              const meta = entry.report
                ? getFactCheckStatusMeta(entry.report.factCheckStatus)
                : null;
              return (
                <tr
                  key={entry.month}
                  className={`${TR_HOVER} ${isSelected ? "bg-brand-surface/30" : ""}`}
                >
                  <td
                    className={`${TD} font-heading font-semibold text-text-primary`}
                  >
                    {formatMonthLabelVi(entry.month)}
                    <span className="ml-2 font-mono text-xs font-normal text-text-muted">
                      ({entry.month})
                    </span>
                  </td>
                  <td className={TD}>
                    {entry.error ? (
                      <span
                        title={entry.error}
                        className="inline-flex items-center rounded-full border border-sptt-red-border/50 bg-sptt-red-bg px-2.5 py-0.5 font-heading text-xs font-semibold text-sptt-red"
                      >
                        Lỗi tải
                      </span>
                    ) : meta ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${meta.badgeClass}`}
                      >
                        <StatusIcon tone={meta.tone} />
                        {meta.label}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-border-strong bg-subsurface px-2.5 py-0.5 font-heading text-xs font-medium text-text-muted">
                        Chưa tạo
                      </span>
                    )}
                  </td>
                  <td
                    className={`${TD} font-mono text-xs text-text-secondary`}
                  >
                    {entry.report?.comparisonPeriod ?? "—"}
                  </td>
                  <td
                    className={`${TD} font-mono text-xs text-text-secondary`}
                  >
                    {entry.report
                      ? formatAuditTimestamp(entry.report.generatedAt)
                      : "—"}
                  </td>
                  <td className={`${TD} text-xs text-text-secondary`}>
                    {entry.report?.zaloDispatchedAt ||
                    entry.report?.emailDispatchedAt ? (
                      <div className="flex flex-wrap gap-1.5">
                        {entry.report.zaloDispatchedAt && (
                          <span className="rounded bg-sptt-stable-bg px-1.5 py-0.5 font-medium text-sptt-stable">
                            Telegram
                          </span>
                        )}
                        {entry.report.emailDispatchedAt && (
                          <span className="rounded bg-brand-surface px-1.5 py-0.5 font-medium text-brand-deep">
                            Email
                          </span>
                        )}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={TD}>
                    <Button
                      size="sm"
                      variant={isSelected ? "primary" : "secondary"}
                      onClick={() => onSelectMonth(entry.month)}
                    >
                      {isSelected ? "Đang xem" : "Xem tháng"}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </ReportPanel>
  );
}
