import Button from "@/components/ui/Button";
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Info,
  Mail,
  MessageSquareText,
  RefreshCw,
  Sparkles,
} from "@/components/ui/Icon";
import { useAiReport } from "@/hooks/useAiReport";
import {
  formatCooldownRemaining,
  formatMonthLabelVi,
} from "@/services/aiReportService";
import type { AuthUser } from "@/types/account";
import AiReportControls from "./ai/AiReportControls";
import AiReportHistoryTable from "./ai/AiReportHistoryTable";
import AiReportInsightCard, {
  VerifiedBadgeNote,
} from "./ai/AiReportInsightCard";
import AiReportMonthlyMetrics from "./ai/AiReportMonthlyMetrics";
import AiReportRecipientsPanel from "./ai/AiReportRecipientsPanel";

export default function AiReportPanel({
  user,
  onNotify,
}: {
  user: AuthUser;
  onNotify: (message: string, variant?: "success" | "error") => void;
}) {
  const isAdmin = user.role === "admin";
  const ai = useAiReport({ enabled: isAdmin, onNotify });

  if (!isAdmin) return null;

  return (
    <div className="space-y-6">
      {/* Header + Primary Trigger CTA */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-primary/30 bg-brand-surface px-2.5 py-0.5 font-heading text-xs font-semibold text-brand-deep">
              <Sparkles aria-hidden="true" className="size-3.5" />
              <span>Chỉ dành cho Quản trị viên</span>
            </span>
            <VerifiedBadgeNote />
          </div>
          <h1 className="mt-2 font-heading text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
            Báo cáo AI điều hành hàng tháng
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-text-muted">
            Tổng hợp phân tích vận hành từ số liệu đã khử định danh, theo dõi
            kiểm chứng và quản lý danh sách nhận báo cáo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={ai.refreshing}
            onClick={ai.handleRefreshAll}
            className="inline-flex items-center gap-1.5"
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${ai.refreshing ? "animate-spin" : ""}`}
            />
            Làm mới
          </Button>
          <Button
            variant="primary"
            disabled={ai.triggering || ai.isInCooldown}
            onClick={() => void ai.handleTrigger()}
            className="inline-flex items-center gap-2"
          >
            {ai.isInCooldown ? (
              <>
                <Clock aria-hidden="true" className="size-4" />
                Chờ {formatCooldownRemaining(ai.cooldownRemainingMs)}
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" className="size-4" />
                {ai.triggering
                  ? "Đang kích hoạt..."
                  : `Tạo báo cáo AI (${formatMonthLabelVi(ai.selectedMonth)})`}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Cooldown / Trigger Feedback Banner */}
      {ai.triggerFeedback && (
        <div
          role={ai.triggerFeedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
            ai.triggerFeedback.tone === "error"
              ? "border-sptt-red-border/50 bg-sptt-red-bg/60 text-sptt-red"
              : ai.triggerFeedback.tone === "warning"
                ? "border-sptt-yellow-border/50 bg-sptt-yellow-bg/60 text-sptt-yellow"
                : "border-brand-primary/35 bg-brand-surface/70 text-brand-deep"
          }`}
        >
          {ai.triggerFeedback.tone === "error" ? (
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
          ) : ai.triggerFeedback.tone === "warning" ? (
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
          ) : (
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          )}
          <p className="leading-5">{ai.triggerFeedback.message}</p>
        </div>
      )}

      {/* Active Delivery Channels Summary Strip */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5">
          <MessageSquareText
            aria-hidden="true"
            className="size-3.5 text-brand-primary"
          />
          Telegram đang bật:{" "}
          <strong className="font-mono text-text-primary">
            {ai.activeTelegramCount}
          </strong>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5">
          <Mail aria-hidden="true" className="size-3.5 text-brand-primary" />
          Email đang bật:{" "}
          <strong className="font-mono text-text-primary">
            {ai.activeEmailCount}
          </strong>
        </span>
      </div>

      {/* Month & Comparison Options */}
      <AiReportControls
        currentMonth={ai.currentMonth}
        selectedMonth={ai.selectedMonth}
        onSelectMonth={ai.selectMonth}
        monthsCount={ai.monthsCount}
        onChangeMonthsCount={ai.setMonthsCount}
        topDiseases={ai.topDiseases}
        onChangeTopDiseases={ai.setTopDiseases}
        showAdvancedCompare={ai.showAdvancedCompare}
        onToggleAdvancedCompare={() =>
          ai.setShowAdvancedCompare((prev) => !prev)
        }
        compareMonth={ai.compareMonth}
        onChangeCompareMonth={ai.setCompareMonth}
        compareMonthsCount={ai.compareMonthsCount}
        onChangeCompareMonthsCount={ai.setCompareMonthsCount}
        displayedComparisonPeriod={ai.report?.comparisonPeriod ?? null}
      />

      {/* AI Report Status, Insights & Mandatory Disclaimer */}
      <AiReportInsightCard
        selectedMonth={ai.selectedMonth}
        report={ai.report}
        loading={ai.loadingReport}
        error={ai.reportError}
        viewMode={ai.viewMode}
        onChangeViewMode={ai.setViewMode}
        parsedFull={ai.parsedFull}
        effectiveSummary={ai.effectiveSummary}
        disclaimerText={ai.disclaimerText}
        pollTimedOut={ai.pollTimedOut}
        checkingStatus={ai.checkingStatus}
        downloading={ai.downloading}
        downloadFallback={ai.downloadFallback}
        onDismissDownloadFallback={ai.dismissDownloadFallback}
        onDownload={() => void ai.handleDownload()}
        onRefresh={ai.retryReport}
        onCheckPendingStatus={() => void ai.handleCheckPendingStatus()}
      />

      {/* Baseline De-identified Monthly Metrics for Cross-Checking */}
      <AiReportMonthlyMetrics
        selectedMonth={ai.selectedMonth}
        monthlyMetrics={ai.monthlyMetrics}
        loading={ai.loadingMetrics}
        error={ai.metricsError}
        onRetry={ai.retryMetrics}
      />

      {/* 6-Month History Table */}
      <AiReportHistoryTable
        history={ai.history}
        loading={ai.loadingHistory}
        error={ai.historyError}
        selectedMonth={ai.selectedMonth}
        onSelectMonth={ai.selectMonth}
        onRetry={ai.retryHistory}
      />

      {/* Telegram & Email Delivery Recipients Management */}
      <AiReportRecipientsPanel
        recipients={ai.recipients}
        loading={ai.loadingRecipients}
        error={ai.recipientsError}
        onRetry={ai.retryRecipients}
        formOpen={ai.recipientFormOpen}
        editingRecipientId={ai.editingRecipientId}
        channel={ai.recipientChannel}
        onChangeChannel={ai.setRecipientChannel}
        destination={ai.recipientDestination}
        onChangeDestination={ai.setRecipientDestination}
        label={ai.recipientLabel}
        onChangeLabel={ai.setRecipientLabel}
        active={ai.recipientActive}
        onChangeActive={ai.setRecipientActive}
        formError={ai.recipientFormError}
        saving={ai.savingRecipient}
        busyRecipientId={ai.busyRecipientId}
        confirmDeleteId={ai.confirmDeleteId}
        onRequestDelete={ai.setConfirmDeleteId}
        onOpenCreate={ai.openCreateRecipientForm}
        onOpenEdit={ai.openEditRecipientForm}
        onCloseForm={ai.closeRecipientForm}
        onSave={(e) => void ai.handleSaveRecipient(e)}
        onToggleActive={(item) => void ai.handleToggleRecipientActive(item)}
        onConfirmDelete={(item) => void ai.handleDeleteRecipient(item)}
      />
    </div>
  );
}
