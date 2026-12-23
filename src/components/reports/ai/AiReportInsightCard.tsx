import Button from "@/components/ui/Button";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Mail,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "@/components/ui/Icon";
import type {
  AiReportDownloadFallback,
  AiReportViewMode,
} from "@/hooks/useAiReport";
import { formatMonthLabelVi } from "@/services/aiReportService";
import type {
  AiReportDetailResponse,
  ParsedAiInsightFull,
} from "@/types/analytics";
import { formatAuditTimestamp } from "@/utils/reports";
import { EmptyReport, ReportLoadingState, ReportPanel } from "../ReportParts";
import { StatusIcon } from "./aiReportStatus";
import { getFactCheckStatusMeta } from "./aiReportStatusMeta";

interface AiReportInsightCardProps {
  selectedMonth: string;
  report: AiReportDetailResponse | null;
  loading: boolean;
  error: string | null;
  viewMode: AiReportViewMode;
  onChangeViewMode: (mode: AiReportViewMode) => void;
  parsedFull: ParsedAiInsightFull;
  effectiveSummary: string | null;
  disclaimerText: string;
  pollTimedOut: boolean;
  checkingStatus?: boolean;
  downloading: boolean;
  downloadFallback?: AiReportDownloadFallback | null;
  onDismissDownloadFallback?: () => void;
  onDownload: () => void;
  onRefresh: () => void;
  onCheckPendingStatus?: () => void;
}

export default function AiReportInsightCard({
  selectedMonth,
  report,
  loading,
  error,
  viewMode,
  onChangeViewMode,
  parsedFull,
  effectiveSummary,
  disclaimerText,
  pollTimedOut,
  checkingStatus = false,
  downloading,
  downloadFallback = null,
  onDismissDownloadFallback,
  onDownload,
  onRefresh,
  onCheckPendingStatus,
}: AiReportInsightCardProps) {
  const statusMeta = report
    ? getFactCheckStatusMeta(report.factCheckStatus)
    : null;

  if (loading) {
    return (
      <ReportLoadingState
        message={`Đang tải báo cáo AI cho ${formatMonthLabelVi(selectedMonth)}...`}
      />
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        className="rounded-xl border border-sptt-red-border/50 bg-sptt-red-bg/50 px-5 py-6 text-center"
      >
        <p className="text-sm font-medium text-sptt-red">{error}</p>
        <Button
          size="sm"
          variant="secondary"
          className="mt-3"
          onClick={onRefresh}
        >
          Thử tải lại
        </Button>
      </section>
    );
  }

  if (!report || !statusMeta) {
    return (
      <div className="space-y-4">
        <EmptyReport
          message={`Chưa có báo cáo AI nào được tạo cho ${formatMonthLabelVi(selectedMonth)}. Nhấn "Tạo báo cáo AI" ở góc trên để kích hoạt đường ống tổng hợp và kiểm chứng số liệu.`}
        />
        <DisclaimerBox text={disclaimerText} />
      </div>
    );
  }

  const hasStructuredFull =
    Boolean(parsedFull.executiveSummary) ||
    parsedFull.highlights.length > 0 ||
    parsedFull.alerts.length > 0;
  const hasAnyInsight =
    Boolean(effectiveSummary) || hasStructuredFull || Boolean(parsedFull.rawText);

  return (
    <ReportPanel
      title={`Báo cáo AI điều hành · ${formatMonthLabelVi(report.reportMonth)}`}
      subtitle={`Mã báo cáo: ${report.reportId} · Kỳ so sánh: ${report.comparisonPeriod ?? "—"} · Tạo lúc: ${formatAuditTimestamp(report.generatedAt)}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-heading text-xs font-semibold ${statusMeta.badgeClass}`}
          >
            <StatusIcon tone={statusMeta.tone} />
            {statusMeta.label}
          </span>
          {report.downloadable && (
            <Button
              size="sm"
              variant="secondary"
              disabled={downloading}
              onClick={onDownload}
              className="inline-flex items-center gap-1.5"
            >
              <Download aria-hidden="true" className="size-3.5" />
              {downloading ? "Đang tạo liên kết..." : "Tải báo cáo gốc"}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5 p-5">
        {/* Status Banner */}
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start sm:justify-between ${statusMeta.bannerClass}`}
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5">
              <StatusIcon tone={statusMeta.tone} />
            </div>
            <div>
              <p className="font-heading text-sm font-bold">
                {statusMeta.label}
              </p>
              <p className="mt-1 text-xs leading-5 opacity-90">
                {statusMeta.description}
              </p>
            </div>
          </div>

          {pollTimedOut && report.factCheckStatus === "PENDING" && (
            <Button
              size="sm"
              variant="secondary"
              disabled={checkingStatus}
              onClick={onCheckPendingStatus ?? onRefresh}
              className="inline-flex shrink-0 items-center gap-1.5"
            >
              <RefreshCw
                aria-hidden="true"
                className={`size-3.5 ${checkingStatus ? "animate-spin" : ""}`}
              />
              {checkingStatus ? "Đang kiểm tra..." : "Kiểm tra lại ngay"}
            </Button>
          )}
        </div>

        {downloadFallback && downloadFallback.reportId === report.reportId && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-sptt-yellow-border/50 bg-sptt-yellow-bg/60 px-4 py-3 text-xs text-sptt-yellow sm:flex-row sm:items-center sm:justify-between"
          >
            <span>
              Trình duyệt đã chặn cửa sổ tải tự động. Nhấn liên kết bên cạnh để
              mở báo cáo gốc trực tiếp.
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <a
                href={downloadFallback.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onDismissDownloadFallback}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sptt-yellow-border bg-surface px-3 py-1.5 font-heading text-xs font-semibold text-text-primary transition-colors hover:bg-subsurface"
              >
                <Download aria-hidden="true" className="size-3.5" />
                Mở báo cáo gốc
              </a>
              {onDismissDownloadFallback && (
                <button
                  type="button"
                  onClick={onDismissDownloadFallback}
                  className="cursor-pointer rounded px-2 py-1 text-xs font-medium text-text-secondary hover:text-text-primary"
                >
                  Ẩn
                </button>
              )}
            </div>
          </div>
        )}

        {pollTimedOut && report.factCheckStatus === "PENDING" && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-lg border border-sptt-yellow-border/50 bg-sptt-yellow-bg/60 px-3.5 py-2.5 text-xs text-sptt-yellow"
          >
            <Clock aria-hidden="true" className="size-4 shrink-0" />
            <span>
              Quá trình tự động cập nhật tạm dừng sau 5 phút. Báo cáo có thể vẫn
              đang hoàn tất, nhấn &ldquo;Kiểm tra lại ngay&rdquo; để lấy trạng
              thái mới nhất.
            </span>
          </div>
        )}

        {/* View Mode Toggle & Dispatch Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div
            className="inline-flex rounded-lg border border-border-strong bg-subsurface p-0.5"
            role="tablist"
            aria-label="Chế độ xem nội dung báo cáo AI"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "full"}
              onClick={() => onChangeViewMode("full")}
              className={`cursor-pointer rounded-md px-3 py-1.5 font-heading text-xs font-semibold transition-colors ${
                viewMode === "full"
                  ? "bg-surface text-brand-deep shadow-clinical-xs"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Báo cáo đầy đủ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "summary"}
              onClick={() => onChangeViewMode("summary")}
              className={`cursor-pointer rounded-md px-3 py-1.5 font-heading text-xs font-semibold transition-colors ${
                viewMode === "summary"
                  ? "bg-surface text-brand-deep shadow-clinical-xs"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Tóm tắt điều hành
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-subsurface px-2.5 py-1">
              <MessageSquareText aria-hidden="true" className="size-3.5" />
              Telegram:{" "}
              <strong className="text-text-primary">
                {report.zaloDispatchedAt
                  ? formatAuditTimestamp(report.zaloDispatchedAt)
                  : "Chưa gửi"}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-subsurface px-2.5 py-1">
              <Mail aria-hidden="true" className="size-3.5" />
              Email:{" "}
              <strong className="text-text-primary">
                {report.emailDispatchedAt
                  ? formatAuditTimestamp(report.emailDispatchedAt)
                  : "Chưa gửi"}
              </strong>
            </span>
          </div>
        </div>

        {/* Insight Content */}
        {!hasAnyInsight ? (
          <div className="rounded-xl border border-dashed border-border-strong bg-subsurface/40 px-5 py-8 text-center text-sm text-text-muted">
            {report.factCheckStatus === "PENDING"
              ? "Nội dung phân tích AI sẽ hiển thị tại đây ngay khi đường ống hoàn tất kiểm chứng số liệu."
              : "Không có nội dung phân tích AI khả dụng cho lượt chạy này. Vui lòng tham khảo bảng số liệu chuẩn bên dưới."}
          </div>
        ) : viewMode === "summary" ? (
          <div className="rounded-xl border border-border-subtle bg-subsurface/35 p-4">
            <h3 className="font-heading text-xs font-semibold text-text-secondary">
              Tóm tắt điều hành
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-primary">
              {effectiveSummary ?? parsedFull.rawText}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {effectiveSummary && (
              <div className="rounded-xl border border-border-subtle bg-subsurface/35 p-4">
                <h3 className="font-heading text-xs font-semibold text-text-secondary">
                  Tóm tắt điều hành
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-primary">
                  {effectiveSummary}
                </p>
              </div>
            )}

            {parsedFull.highlights.length > 0 && (
              <div className="rounded-xl border border-sptt-stable-border/40 bg-sptt-stable-bg/35 p-4">
                <h3 className="flex items-center gap-1.5 font-heading text-xs font-semibold text-sptt-stable">
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                  Điểm nổi bật &amp; xu hướng chính
                </h3>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-6 text-text-primary">
                  {parsedFull.highlights.map((item, idx) => (
                    <li key={`hl-${idx}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {parsedFull.alerts.length > 0 && (
              <div className="rounded-xl border border-sptt-yellow-border/50 bg-sptt-yellow-bg/45 p-4">
                <h3 className="flex items-center gap-1.5 font-heading text-xs font-semibold text-sptt-yellow">
                  <AlertTriangle aria-hidden="true" className="size-4" />
                  Cảnh báo &amp; khuyến nghị vận hành
                </h3>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-6 text-text-primary">
                  {parsedFull.alerts.map((item, idx) => (
                    <li key={`al-${idx}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {parsedFull.rawText && !hasStructuredFull && (
              <div className="rounded-xl border border-border-subtle bg-subsurface/35 p-4">
                <h3 className="flex items-center gap-1.5 font-heading text-xs font-semibold text-text-secondary">
                  <Info aria-hidden="true" className="size-4" />
                  Nội dung báo cáo chi tiết
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-primary">
                  {parsedFull.rawText}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Mandatory AI Disclaimer */}
        <DisclaimerBox text={disclaimerText} />
      </div>
    </ReportPanel>
  );
}

function DisclaimerBox({ text }: { text: string }) {
  return (
    <div
      role="note"
      aria-label="Tuyên bố miễn trừ trách nhiệm AI"
      className="flex items-start gap-3 rounded-xl border border-sptt-yellow-border/50 bg-sptt-yellow-bg/50 px-4 py-3 text-xs leading-5 text-text-secondary"
    >
      <ShieldAlert
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-sptt-yellow"
      />
      <p>{text}</p>
    </div>
  );
}

export function VerifiedBadgeNote() {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-sptt-stable">
      <ShieldCheck aria-hidden="true" className="size-3.5" />
      <span>Dữ liệu đã khử định danh</span>
    </span>
  );
}
