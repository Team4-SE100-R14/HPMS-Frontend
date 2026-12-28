import Button from "@/components/ui/Button";
import {
  AlertCircle,
  Download,
  FileImage,
  FileText,
  FlaskConical,
  X,
} from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import {
  formatParaclinicalServiceType,
  formatPortalDate,
  formatPortalDateTime,
  formatPortalFileSize,
  formatPortalStatus,
} from "@/services/patientPortalService";
import type { PatientEncounterDetailResponse } from "@/types/patient";

export interface EncounterDetailModalProps {
  encounterId: string;
  detail: PatientEncounterDetailResponse | null;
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

export default function EncounterDetailModal({
  encounterId,
  detail,
  loading,
  error,
  downloadingAttachmentId,
  downloadError,
  onRetry,
  onClose,
  onDownloadAttachment,
}: EncounterDetailModalProps) {
  return (
    <Modal
      titleId="encounter-detail-title"
      onClose={onClose}
      widthClass="max-w-4xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-4">
        <div>
          <h2
            id="encounter-detail-title"
            className="heading-page text-text-primary"
          >
            Phiếu khám <span className="mono-data">{encounterId}</span>
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết lượt khám"
          className="cursor-pointer rounded-lg p-2 text-text-muted hover:bg-subsurface hover:text-text-primary"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </button>
      </div>

      <div className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
        {loading && (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-xl bg-subsurface" />
            <div className="h-32 animate-pulse rounded-xl bg-subsurface" />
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
            <dl className="grid gap-3 rounded-xl border border-border-subtle bg-subsurface/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="caption-meta text-text-muted">Ngày khám</dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {formatPortalDate(detail.examDate)}
                </dd>
              </div>
              <div>
                <dt className="caption-meta text-text-muted">Hoàn tất lúc</dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {formatPortalDateTime(detail.completedAt)}
                </dd>
              </div>
              <div>
                <dt className="caption-meta text-text-muted">Bác sĩ khám</dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {detail.doctor?.fullName || "Chưa cập nhật"}
                </dd>
              </div>
              <div>
                <dt className="caption-meta text-text-muted">Chuyên khoa</dt>
                <dd className="body-clinical mt-0.5 font-semibold text-text-primary">
                  {detail.doctor?.departmentName || "Chưa cập nhật"} ·{" "}
                  {formatPortalStatus(detail.status)}
                </dd>
              </div>
            </dl>

            <section className="space-y-3 rounded-xl border border-border-subtle p-4">
              <h3 className="heading-card text-text-primary">
                Chẩn đoán &amp; kết luận
              </h3>
              <div className="space-y-2">
                <p className="body-clinical text-text-secondary">
                  <strong className="text-text-primary">Chẩn đoán chính:</strong>{" "}
                  {detail.diagnosis ? (
                    <>
                      <span className="mono-data font-semibold text-brand-deep">
                        {detail.diagnosis.icd10Code}
                      </span>{" "}
                      — {detail.diagnosis.diseaseName}
                    </>
                  ) : (
                    "Chưa ghi nhận chẩn đoán"
                  )}
                </p>
                {(detail.secondaryDiagnoses?.length ?? 0) > 0 && (
                  <div className="body-clinical text-text-secondary">
                    <strong className="text-text-primary">
                      Chẩn đoán kèm theo:
                    </strong>
                    <ul className="mt-1 space-y-1 pl-4">
                      {detail.secondaryDiagnoses?.map((item) => (
                        <li key={item.icd10Code} className="list-disc">
                          <span className="mono-data font-semibold text-brand-deep">
                            {item.icd10Code}
                          </span>{" "}
                          — {item.diseaseName}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="body-clinical text-text-secondary">
                  <strong className="text-text-primary">Kết luận:</strong>{" "}
                  {detail.conclusion || "Không có ghi chú kết luận"}
                </p>
                {detail.doctorInstructions && (
                  <div className="rounded-lg border border-info/20 bg-info-bg p-3 text-info">
                    <p className="label-ui font-bold">Lời dặn của bác sĩ</p>
                    <p className="body-clinical mt-1 whitespace-pre-line">
                      {detail.doctorInstructions}
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="heading-card flex items-center gap-2 text-text-primary">
                <FlaskConical
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4 text-brand-deep"
                />
                Đơn thuốc ({detail.prescriptions.length})
              </h3>
              {detail.prescriptions.length === 0 ? (
                <p className="body-clinical rounded-xl border border-border-subtle bg-subsurface/40 p-4 text-text-muted">
                  Lượt khám này không có đơn thuốc.
                </p>
              ) : (
                <div className="space-y-3">
                  {detail.prescriptions.map((prescription) => (
                    <div
                      key={prescription.prescriptionCode}
                      className="overflow-hidden rounded-xl border border-border-subtle"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-subsurface/60 px-4 py-2.5">
                        <span className="mono-data text-sm font-bold text-text-primary">
                          Đơn {prescription.prescriptionCode}
                        </span>
                        <span className="caption-meta text-text-muted">
                          Kê lúc: {formatPortalDateTime(prescription.prescribedAt)}
                        </span>
                      </div>
                      <div className="divide-y divide-border-subtle">
                        {prescription.medicines.map((med, idx) => (
                          <div
                            key={`${prescription.prescriptionCode}-${med.medicationName}-${idx}`}
                            className="grid gap-2 px-4 py-3 sm:grid-cols-12 sm:items-center"
                          >
                            <div className="sm:col-span-5">
                              <p className="font-semibold text-text-primary">
                                {med.medicationName}
                                {med.strength ? ` (${med.strength})` : ""}
                              </p>
                              {med.activeIngredient && (
                                <p className="caption-meta text-text-muted">
                                  Hoạt chất: {med.activeIngredient}
                                </p>
                              )}
                            </div>
                            <div className="sm:col-span-4">
                              <p className="body-clinical text-text-secondary">
                                {med.usageFrequency || "Theo chỉ định"}
                                {med.administrationRoute
                                  ? ` · ${med.administrationRoute}`
                                  : ""}
                              </p>
                              {med.dosageInstructions && (
                                <p className="caption-meta text-text-muted">
                                  {med.dosageInstructions}
                                </p>
                              )}
                            </div>
                            <div className="sm:col-span-3 sm:text-right">
                              <p className="font-semibold text-text-primary">
                                {med.quantity ?? "—"} {med.unit || ""}
                              </p>
                              {med.durationDays != null && (
                                <p className="caption-meta text-text-muted">
                                  {med.durationDays} ngày
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h3 className="heading-card flex items-center gap-2 text-text-primary">
                <FileImage
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4 text-brand-deep"
                />
                Kết quả cận lâm sàng ({detail.paraclinicalResults.length})
              </h3>
              {detail.paraclinicalResults.length === 0 ? (
                <p className="body-clinical rounded-xl border border-border-subtle bg-subsurface/40 p-4 text-text-muted">
                  Không có kết quả cận lâm sàng đi kèm.
                </p>
              ) : (
                <div className="space-y-3">
                  {detail.paraclinicalResults.map((result) => (
                    <div
                      key={result.detailId}
                      className="rounded-xl border border-border-subtle p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-4 w-4 text-brand-deep"
                          />
                          <span className="font-semibold text-text-primary">
                            {result.serviceName}
                          </span>
                          <span className="caption-meta rounded-full bg-brand-surface px-2.5 py-0.5 font-medium text-brand-deep">
                            {formatParaclinicalServiceType(result.serviceType)}
                          </span>
                        </div>
                        <span className="caption-meta text-text-muted">
                          {formatPortalDateTime(result.completedAt)}
                        </span>
                      </div>
                      {result.quantitativeResult && (
                        <p className="body-clinical mt-2 text-text-secondary">
                          <strong className="text-text-primary">
                            Chỉ số:
                          </strong>{" "}
                          {result.quantitativeResult}
                        </p>
                      )}
                      {result.qualitativeConclusion && (
                        <p className="body-clinical mt-1 text-text-secondary">
                          <strong className="text-text-primary">
                            Kết luận:
                          </strong>{" "}
                          {result.qualitativeConclusion}
                        </p>
                      )}
                      {result.attachments.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {result.attachments.map((file) => (
                            <Button
                              key={file.attachmentId}
                              variant="secondary"
                              size="sm"
                              disabled={downloadingAttachmentId !== null}
                              onClick={() =>
                                onDownloadAttachment(
                                  result.detailId,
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
                              <span>
                                {downloadingAttachmentId === file.attachmentId
                                  ? `Đang mở ${file.fileName}...`
                                  : `${file.fileName} (${formatPortalFileSize(file.sizeBytes)})`}
                              </span>
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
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
