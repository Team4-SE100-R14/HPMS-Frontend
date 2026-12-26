import { useState } from "react"
import Button from "@/components/ui/Button"
import {
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileImage,
  FileText,
  FlaskConical,
  X,
} from "@/components/ui/Icon"
import Modal from "@/components/ui/Modal"
import { Notice } from "@/components/ui/Notice"
import {
  formatParaclinicalStatusLabel,
  getDetailedErrorMessage,
  isSafePortalDownloadUrl,
  paraclinicalService,
} from "@/services"
import type {
  BackendParaclinicalStatus,
  ParaclinicalOrderResponse,
} from "@/types/paraclinical"
import { formatAuditTimestamp } from "@/utils/auditLog"

export default function ClinicalOrderResultModal({
  encounterId,
  order,
  patientName,
  patientId,
  onClose,
  onAcknowledged,
}: {
  encounterId: string
  order: ParaclinicalOrderResponse
  patientName: string
  patientId: string
  onClose: () => void
  onAcknowledged: (updatedOrder: ParaclinicalOrderResponse) => void
}) {
  const [acknowledging, setAcknowledging] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [error, setError] = useState("")

  const completedCount = order.details.filter(
    (item) => item.status === "COMPLETED",
  ).length

  const handleDownloadAttachment = async (
    detailId: string,
    attachmentId: string,
  ) => {
    if (downloadingId) return
    setError("")
    setDownloadingId(attachmentId)
    try {
      const download = await paraclinicalService.getAttachmentDownloadUrl(
        detailId,
        attachmentId,
      )
      if (!isSafePortalDownloadUrl(download.url)) {
        setError("Liên kết tải tệp đính kèm không hợp lệ hoặc không an toàn.")
        return
      }
      window.open(download.url.trim(), "_blank", "noopener,noreferrer")
    } catch (err) {
      setError(
        getDetailedErrorMessage(err, "Không thể lấy đường dẫn tải tệp đính kèm."),
      )
    } finally {
      setDownloadingId(null)
    }
  }

  const handleAcknowledge = async () => {
    if (acknowledging) return
    setError("")
    setAcknowledging(true)
    try {
      const updated = await paraclinicalService.acknowledgeOrder(
        encounterId,
        order.orderId,
      )
      onAcknowledged(updated)
    } catch (err) {
      setError(
        getDetailedErrorMessage(
          err,
          "Không thể xác nhận đã xem kết quả cận lâm sàng.",
        ),
      )
    } finally {
      setAcknowledging(false)
    }
  }

  return (
    <Modal
      titleId="cls-result-title"
      descriptionId="cls-result-desc"
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
      onClose={onClose}
    >
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border-subtle px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-brand-surface px-2.5 py-0.5 font-mono text-xs font-bold text-brand-deep">
              {order.orderId}
            </span>
            {order.acknowledgedAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-normal-bg px-2.5 py-0.5 text-xs font-semibold text-normal">
                <FileCheck
                  aria-hidden="true"
                  strokeWidth={2}
                  className="h-3.5 w-3.5"
                />
                BS đã xác nhận ({formatAuditTimestamp(order.acknowledgedAt)})
              </span>
            ) : order.status === "COMPLETED" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">
                <Clock
                  aria-hidden="true"
                  strokeWidth={2}
                  className="h-3.5 w-3.5"
                />
                Chờ bác sĩ xác nhận đã xem
              </span>
            ) : null}
          </div>
          <h2
            id="cls-result-title"
            className="mt-2 font-display text-xl font-semibold text-text-primary"
          >
            Kết quả cận lâm sàng
          </h2>
          <p id="cls-result-desc" className="mt-1 text-sm text-text-muted">
            {patientName} (<span className="font-mono">{patientId}</span>) ·{" "}
            {completedCount}/{order.details.length} dịch vụ hoàn tất
          </p>
        </div>
        <Button
          variant="ghost"
          className="shrink-0 px-2"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
        <div className="grid gap-3 rounded-xl border border-border-subtle bg-canvas p-4 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs text-text-muted">Bác sĩ chỉ định</div>
            <div className="mt-0.5 font-semibold text-text-primary">
              {order.orderedByName || order.orderedByStaffId || "—"}
            </div>
            <div className="mt-0.5 font-mono text-xs text-text-muted">
              {formatAuditTimestamp(order.orderedAt)}
            </div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-xs text-text-muted">Chẩn đoán sơ bộ</div>
            <div className="mt-0.5 font-semibold text-text-primary">
              {order.provisionalDiagnosis}
            </div>
          </div>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="space-y-4">
          {order.details.map((detail) => (
            <div
              key={detail.detailId}
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-subsurface/60 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <FlaskConical
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-4 w-4 text-brand-deep"
                  />
                  <span className="rounded bg-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                    {detail.serviceCode}
                  </span>
                  <span className="font-semibold text-text-primary">
                    {detail.serviceName}
                  </span>
                  <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] text-text-muted">
                    {formatParaclinicalStatusLabel(
                      detail.status as BackendParaclinicalStatus,
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                  {(detail.technicianName || detail.technicianId) && (
                    <span>{detail.technicianName || detail.technicianId}</span>
                  )}
                  {detail.completedTime && (
                    <span className="font-mono">
                      {formatAuditTimestamp(detail.completedTime)}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-3 p-4">
                {detail.quantitativeResult && (
                  <div>
                    <div className="text-xs font-semibold text-text-muted">
                      Kết quả định lượng
                    </div>
                    <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-border-subtle bg-canvas p-3 font-mono text-xs leading-relaxed text-text-primary">
                      {detail.quantitativeResult}
                    </pre>
                  </div>
                )}

                <div>
                  <div className="text-xs font-semibold text-text-muted">
                    {detail.serviceType === "IMAGING"
                      ? "Mô tả hình ảnh & Kết luận"
                      : "Nhận định của KTV"}
                  </div>
                  <div className="mt-1 rounded-lg border border-border-subtle bg-canvas p-3 text-sm leading-relaxed text-text-primary">
                    {detail.qualitativeConclusion ||
                      "Chưa có mô tả kết quả chi tiết."}
                  </div>
                </div>

                {detail.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {detail.attachments.map((att) => (
                      <button
                        key={att.attachmentId}
                        type="button"
                        disabled={downloadingId !== null}
                        onClick={() =>
                          void handleDownloadAttachment(
                            detail.detailId,
                            att.attachmentId,
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-brand-primary hover:bg-brand-surface disabled:opacity-60"
                      >
                        {att.mimeType.startsWith("image/") ||
                        att.mimeType === "application/dicom" ? (
                          <FileImage
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-4 w-4 text-info"
                          />
                        ) : (
                          <FileText
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-4 w-4 text-critical"
                          />
                        )}
                        <span>
                          {downloadingId === att.attachmentId
                            ? "Đang mở..."
                            : att.fileName}
                        </span>
                        <Download
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className="h-3.5 w-3.5 text-text-muted"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-canvas px-6 py-4">
        <div className="text-xs text-text-muted">
          {order.acknowledgedAt
            ? `Đã xác nhận xem lúc ${formatAuditTimestamp(order.acknowledgedAt)}.`
            : "Bác sĩ cần xác nhận đã xem kết quả trước khi ký duyệt khóa phiếu khám."}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          {order.status === "COMPLETED" && !order.acknowledgedAt && (
            <Button
              variant="success"
              disabled={acknowledging}
              onClick={() => void handleAcknowledge()}
            >
              <CheckCircle2
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
              {acknowledging ? "Đang xác nhận..." : "Xác nhận đã xem kết quả"}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
