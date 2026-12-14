import Button from "@/components/ui/Button";
import { AlertCircle, Download, FileImage, X } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import {
  formatParaclinicalServiceType,
  formatPortalDateTime,
  formatPortalFileSize,
  formatPortalStatus,
} from "@/services/patientPortalService";
import type { PatientParaclinicalResultDetailResponse } from "@/types/patient";

export interface ParaclinicalResultDetailModalProps {
  detailId: string;
  detail: PatientParaclinicalResultDetailResponse | null;
  loading: boolean;
  error: string;
  downloadingAttachmentId: string | null;
  downloadError: string;
  onRetry: () => void;
  onClose: () => void;
  onDownloadAttachment: (
    detailId: string,
    attachmentId: string,
    fileName: string,
  ) => void;
}

export default function ParaclinicalResultDetailModal({
  detailId,
  detail,
  loading,
  error,
  downloadingAttachmentId,
  downloadError,
  onRetry,
  onClose,
  onDownloadAttachment,
}: ParaclinicalResultDetailModalProps) {
  return (
    <Modal
      titleId="paraclinical-detail-title"
      onClose={onClose}
      widthClass="max-w-3xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-4">
        <div>
          <p className="label-ui text-brand-deep">KẾT QUẢ CẬN LÂM SÀNG</p>
          <h2
            id="paraclinical-detail-title"
            className="heading-page mt-0.5 text-text-primary"
          >
            {detail?.serviceName || (
              <>
                Kết quả <span className="mono-data">{detailId}</span>
              </>
            )}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết kết quả cận lâm sàng"
          className="cursor-pointer rounded-lg p-2 text-text-muted hover:bg-subsurface hover:text-text-primary"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </button>
      </div>

      <div className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
        {loading && (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-xl bg-subsurface" />
            <div className="h-28 animate-pulse rounded-xl bg-subsurface" />
          </div>
        )}

        {error && !loading && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-critical/25 bg-critical-bg p-4 text-critical sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                aria-hidden="true"
                strokeWidth={1.75}
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <p className="body-clinical">{error}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Thử lại
            </Button>
          </div>
        )}

        {downloadError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-critical/25 bg-critical-bg p-3.5 text-critical"
          >
            <AlertCircle
              aria-hidden="true"
              strokeWidth={1.75}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <p className="body-clinical">{downloadError}</p>
          </div>
        )}

        {detail && !loading && (
          <>
            <dl className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/50 p-4 sm:grid-cols-2">
              <div>
                <dt className="caption-meta text-text-muted">Loại dịch vụ</dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {formatParaclinicalServiceType(detail.serviceType)} ·{" "}
                  {formatPortalStatus(detail.status)}
                </dd>
              </div>
              <div>
                <dt className="caption-meta text-text-muted">Hoàn tất lúc</dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {formatPortalDateTime(detail.completedAt)}
                </dd>
              </div>
              <div>
                <dt className="caption-meta text-text-muted">
                  Bác sĩ chỉ định
                </dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {detail.orderedBy || "Chưa cập nhật"}
                </dd>
              </div>
              <div>
                <dt className="caption-meta text-text-muted">Mã tham chiếu</dt>
                <dd className="mono-data caption-meta mt-0.5 text-text-primary">
                  Phiếu: {detail.orderId} · Lượt khám: {detail.encounterId}
                </dd>
              </div>
            </dl>

            <section className="space-y-3 rounded-xl border border-border-subtle p-4">
              <div>
                <h3 className="label-ui text-text-muted">
                  Kết quả định lượng / chỉ số
                </h3>
                <p className="body-patient mt-1 whitespace-pre-line text-text-primary">
                  {detail.quantitativeResult || "Không có chỉ số định lượng."}
                </p>
              </div>
              <div className="border-t border-border-subtle pt-3">
                <h3 className="label-ui text-text-muted">Kết luận chuyên môn</h3>
                <p className="body-patient mt-1 whitespace-pre-line text-text-primary">
                  {detail.qualitativeConclusion || "Chưa có mô tả kết luận."}
                </p>
              </div>
            </section>

            <section className="space-y-2.5">
              <h3 className="heading-card flex items-center gap-2 text-text-primary">
                <FileImage
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4 text-brand-deep"
                />
                Tệp đính kèm ({detail.attachments.length})
              </h3>
              {detail.attachments.length === 0 ? (
                <p className="body-clinical rounded-xl border border-border-subtle bg-subsurface/40 p-4 text-text-muted">
                  Không có tệp hình ảnh hoặc tài liệu đính kèm.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detail.attachments.map((file) => (
                    <li
                      key={file.attachmentId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-text-primary">
                          {file.fileName}
                        </p>
                        <p className="caption-meta text-text-muted">
                          {file.mimeType} · {formatPortalFileSize(file.sizeBytes)}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={downloadingAttachmentId !== null}
                        onClick={() =>
                          onDownloadAttachment(
                            detail.detailId,
                            file.attachmentId,
                            file.fileName,
                          )
                        }
                      >
                        <Download
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className="h-4 w-4"
                        />
                        {downloadingAttachmentId === file.attachmentId
                          ? "Đang tạo liên kết..."
                          : "Mở / Tải tệp"}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <div className="flex justify-end border-t border-border-subtle px-6 py-3.5">
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Modal>
  );
}
