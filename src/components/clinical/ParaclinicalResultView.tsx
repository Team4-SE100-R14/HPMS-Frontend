import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Button from "@/components/ui/Button";
import {
  AlertCircle,
  Check,
  Download,
  FileImage,
  FileText,
  Upload,
  X,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { TextArea } from "@/components/ui/TextArea";
import { TextInput } from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import {
  getDetailedErrorMessage,
  isAbortError,
} from "@/services/apiError";
import {
  buildQuantitativeMetricsResult,
  formatParaclinicalStatusLabel,
  inferParaclinicalContentType,
  paraclinicalService,
  type UploadProgress,
} from "@/services/paraclinicalService";
import type {
  BackendParaclinicalStatus,
  MediaAttachmentResponse,
  ParaclinicalDetailResponse,
  ParaclinicalOrderStatus,
  WorklistItemResponse,
} from "@/types/paraclinical";
import {
  evaluateMetricFlag,
  getMetricTemplatesForService,
  type MetricEvaluationFlag,
} from "@/utils/paraclinicalCatalog";

export interface ActiveParaclinicalDetail {
  worklistItem: WorklistItemResponse;
  orderId: string;
  orderStatus: ParaclinicalOrderStatus;
  detail: ParaclinicalDetailResponse;
  readOnlySummaryOnly?: boolean;
}

export interface ParaclinicalResultViewProps {
  active: ActiveParaclinicalDetail;
  onBack: () => void;
  onCompleted?: () => void;
  onDetailChange: (next: ActiveParaclinicalDetail) => void;
}

const MAX_RESULT_LENGTH = 2000;

const METRIC_FLAG_BADGE_MAP: Readonly<
  Record<MetricEvaluationFlag, { label: string; className: string }>
> = {
  high: { label: "Cao ↑", className: "bg-critical-bg text-critical" },
  low: { label: "Thấp ↓", className: "bg-warning-bg text-warning" },
  normal: { label: "Bình thường", className: "bg-normal-bg text-normal" },
  qualitative: { label: "Đã nhập", className: "bg-info-bg text-info" },
  invalid: { label: "Không phải số", className: "bg-warning-bg text-warning" },
  empty: { label: "Chưa nhập", className: "bg-subsurface text-text-muted" },
};

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("vi-VN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ParaclinicalStatusBadge({
  status,
}: {
  status: BackendParaclinicalStatus;
}) {
  const styles: Record<BackendParaclinicalStatus, string> = {
    PENDING: "bg-warning-bg text-warning",
    PROCESSING: "bg-info-bg text-info",
    COMPLETED: "bg-normal-bg text-normal",
  };

  return (
    <span
      className={`caption-meta inline-flex rounded-full px-3 py-1 font-semibold ${styles[status]}`}
    >
      {formatParaclinicalStatusLabel(status)}
    </span>
  );
}

export function ParaclinicalResultView({
  active,
  onBack,
  onCompleted,
  onDetailChange,
}: ParaclinicalResultViewProps) {
  const { worklistItem, orderId, orderStatus, detail, readOnlySummaryOnly } =
    active;
  const isCompleted = detail.status === "COMPLETED" || Boolean(readOnlySummaryOnly);
  const canEdit = detail.status === "PROCESSING" && !readOnlySummaryOnly;

  const metricTemplates = useMemo(
    () =>
      detail.serviceType === "LABORATORY"
        ? getMetricTemplatesForService(detail.serviceCode, detail.serviceName)
        : [],
    [detail.serviceCode, detail.serviceName, detail.serviceType],
  );

  const [metricValues, setMetricValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(metricTemplates.map((row) => [row.key, ""])),
  );
  const [quantitativeResult, setQuantitativeResult] = useState(
    detail.quantitativeResult ?? "",
  );
  const [qualitativeConclusion, setQualitativeConclusion] = useState(
    detail.qualitativeConclusion ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [uploadState, setUploadState] = useState<{
    fileName: string;
    progress: UploadProgress;
  } | null>(null);
  const [busyAttachmentId, setBusyAttachmentId] = useState<string | null>(null);
  const toast = useToast();
  const setNotice = (msg: string) => {
    if (msg.trim()) {
      toast.show(msg, "success");
    } else {
      toast.clear();
    }
  };
  const [error, setErrorState] = useState("");
  const setError = (msg: string) => {
    setErrorState(msg);
    if (msg.trim()) {
      toast.show(msg, "error");
    }
  };
  const [downloadFallback, setDownloadFallback] = useState<{
    fileName: string;
    url: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
    };
  }, []);

  const isUploading = uploadState !== null;
  const enteredMetricCount = metricTemplates.filter(
    (row) =>
      evaluateMetricFlag(metricValues[row.key] ?? "", row.min, row.max) !==
      "empty",
  ).length;

  const applyMetricsToQuantitative = () => {
    if (metricTemplates.length === 0) return;
    const result = buildQuantitativeMetricsResult(metricTemplates, metricValues);
    if (result.invalidLabel) {
      setNotice("");
      setError(
        `Giá trị chỉ số "${result.invalidLabel}" chưa phải là số hợp lệ. Vui lòng kiểm tra lại trước khi chèn.`,
      );
      return;
    }
    if (result.insertedCount === 0) {
      setNotice("");
      setError(
        "Vui lòng nhập ít nhất một chỉ số xét nghiệm trước khi chèn vào kết quả định lượng.",
      );
      return;
    }
    setQuantitativeResult(result.text);
    setError("");
    setNotice(
      `Đã chèn ${result.insertedCount} chỉ số đã nhập vào ô Kết quả định lượng.`,
    );
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file || !canEdit || isUploading) return;
    setError("");
    setNotice("");
    setDownloadFallback(null);

    const contentType = inferParaclinicalContentType(file);
    if (!contentType) {
      setError(
        "Định dạng tệp không được hỗ trợ. Chỉ nhận tệp PDF, JPEG, PNG và ảnh DICOM (.dcm).",
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size <= 0) {
      setError("Tệp đính kèm không được rỗng.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadState({
      fileName: file.name,
      progress: {
        uploadedBytes: 0,
        totalBytes: file.size,
        completedParts: 0,
        totalParts: 1,
        percent: 0,
      },
    });

    try {
      const attachment = await paraclinicalService.uploadAttachment(
        detail.detailId,
        file,
        {
          signal: controller.signal,
          onProgress: (progress) => {
            setUploadState({ fileName: file.name, progress });
          },
        },
      );

      const exists = detail.attachments.some(
        (item) => item.attachmentId === attachment.attachmentId,
      );
      const nextAttachments: MediaAttachmentResponse[] = exists
        ? detail.attachments
        : [...detail.attachments, attachment];

      onDetailChange({
        ...active,
        detail: {
          ...detail,
          attachments: nextAttachments,
        },
      });
      setNotice(`Đã tải lên và đính kèm tệp ${attachment.fileName}.`);
    } catch (err) {
      if (isAbortError(err)) {
        setNotice("Đã hủy tải lên và dọn dẹp phiên tải trên máy chủ lưu trữ.");
      } else {
        setError(getDetailedErrorMessage(err));
      }
    } finally {
      uploadAbortRef.current = null;
      setUploadState(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleAbortUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const handleDeleteAttachment = async (attachment: MediaAttachmentResponse) => {
    if (!canEdit || busyAttachmentId || isUploading) return;
    setError("");
    setNotice("");
    setBusyAttachmentId(attachment.attachmentId);
    try {
      await paraclinicalService.deleteAttachment(
        detail.detailId,
        attachment.attachmentId,
      );
      onDetailChange({
        ...active,
        detail: {
          ...detail,
          attachments: detail.attachments.filter(
            (item) => item.attachmentId !== attachment.attachmentId,
          ),
        },
      });
      setNotice(`Đã xóa tệp ${attachment.fileName}.`);
    } catch (err) {
      setError(getDetailedErrorMessage(err));
    } finally {
      setBusyAttachmentId(null);
    }
  };

  const handleDownloadAttachment = async (
    attachment: MediaAttachmentResponse,
  ) => {
    if (busyAttachmentId) return;
    setError("");
    setDownloadFallback(null);
    setBusyAttachmentId(attachment.attachmentId);
    try {
      const res = await paraclinicalService.getAttachmentDownloadUrl(
        detail.detailId,
        attachment.attachmentId,
      );
      const opened = window.open(res.url, "_blank", "noopener,noreferrer");
      if (!opened) {
        setDownloadFallback({ fileName: res.fileName, url: res.url });
      }
    } catch (err) {
      setError(getDetailedErrorMessage(err));
    } finally {
      setBusyAttachmentId(null);
    }
  };

  const handleSaveResult = async () => {
    if (!canEdit || saving || isUploading) return;
    setError("");
    setNotice("");

    const qText = quantitativeResult.trim();
    const cText = qualitativeConclusion.trim();
    if (!qText && !cText) {
      setError(
        "Phải nhập ít nhất một kết quả định lượng hoặc kết luận mô tả trước khi lưu.",
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await paraclinicalService.saveResult(detail.detailId, {
        quantitativeResult: qText || null,
        qualitativeConclusion: cText || null,
      });
      onDetailChange({
        ...active,
        orderId: updated.orderId,
        orderStatus: updated.orderStatus,
        detail: updated.detail,
        worklistItem: {
          ...worklistItem,
          status: updated.detail.status,
          technicianId: updated.detail.technicianId,
          technicianName: updated.detail.technicianName,
        },
      });
      setQuantitativeResult(updated.detail.quantitativeResult ?? qText);
      setQualitativeConclusion(updated.detail.qualitativeConclusion ?? cText);
      setNotice(
        updated.orderStatus === "COMPLETED"
          ? `Đã lưu kết quả ${updated.detail.serviceName}. Toàn bộ phiếu ${updated.orderId} đã hoàn tất.`
          : `Đã lưu kết quả ${updated.detail.serviceName}. Phiếu ${updated.orderId} đang ở trạng thái Đang thực hiện.`,
      );
      onCompleted?.();
    } catch (err) {
      setError(getDetailedErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 pb-28 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="label-ui text-brand-deep">
              Phiếu <span className="mono-data">{orderId}</span> ·{" "}
              <span className="mono-data">{detail.detailId}</span>
            </span>
            <ParaclinicalStatusBadge status={detail.status} />
          </div>
          <h1 className="display-kpi mt-2 text-text-primary">
            {detail.serviceName}
          </h1>
          <p className="body-clinical mt-2 text-text-muted">
            {!readOnlySummaryOnly && (
              <>
                Trạng thái phiếu:{" "}
                <strong>{formatParaclinicalStatusLabel(orderStatus)}</strong> ·{" "}
              </>
            )}
            Mã dịch vụ <span className="mono-data">{detail.serviceCode}</span>
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={isUploading || saving}
          onClick={onBack}
        >
          Quay lại hàng đợi
        </Button>
      </div>

      {readOnlySummaryOnly && (
        <div
          role="status"
          className="body-clinical mb-5 flex items-start gap-2 rounded-xl border border-info/30 bg-info-bg p-4 text-info"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            Dịch vụ này đã hoàn tất bởi{" "}
            <strong>{detail.technicianName || "KTV khác"}</strong>. Bạn chỉ có
            thể xem thông tin chỉ định từ hàng đợi.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="body-clinical mb-5 flex items-start gap-2.5 rounded-xl border border-critical-border bg-critical-bg p-4 text-critical"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="space-y-6">
        <ResultSection title="Thông tin chỉ định">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <ReadOnlyDatum
              label="Bệnh nhân"
              value={`${worklistItem.patientName} (${worklistItem.patientId})`}
            />
            <ReadOnlyDatum
              label="Bác sĩ chỉ định"
              value={worklistItem.orderedByName || "—"}
            />
            <ReadOnlyDatum
              label="KTV thực hiện"
              value={detail.technicianName || worklistItem.technicianName || "—"}
            />
            <ReadOnlyDatum
              label="Thời gian chỉ định"
              value={formatDateTime(worklistItem.orderedAt)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ReadOnlyDatum
              label="Chẩn đoán sơ bộ"
              value={worklistItem.provisionalDiagnosis || "—"}
            />
            <ReadOnlyDatum
              label="Tiếp nhận / Hoàn tất"
              value={`${formatDateTime(detail.startedTime ?? worklistItem.startedTime)} · ${formatDateTime(detail.completedTime)}`}
            />
          </div>
        </ResultSection>

        {!readOnlySummaryOnly && (
          <ResultSection title="Kết quả">
          {metricTemplates.length > 0 && canEdit && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="caption-meta text-text-muted">
                  Bảng nhập nhanh chỉ số xét nghiệm (chỉ các chỉ số đã nhập mới
                  được chèn):
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={enteredMetricCount === 0}
                  onClick={applyMetricsToQuantitative}
                >
                  Chèn vào kết quả định lượng
                </Button>
              </div>
              <div className="overflow-hidden rounded-xl border border-border-subtle">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="caption-meta border-b border-border-strong bg-subsurface font-semibold text-text-secondary">
                      <tr>
                        {[
                          "Chỉ số",
                          "Kết quả",
                          "Đơn vị",
                          "Khoảng tham chiếu",
                          "Đánh giá tự động",
                        ].map((heading) => (
                          <th key={heading} className="px-4 py-3">
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {metricTemplates.map((row) => {
                        const currentVal = metricValues[row.key] ?? "";
                        const flag = evaluateMetricFlag(
                          currentVal,
                          row.min,
                          row.max,
                        );
                        const badge = METRIC_FLAG_BADGE_MAP[flag];
                        return (
                          <tr
                            key={row.key}
                            className="border-t border-border-subtle"
                          >
                            <td className="px-4 py-3 font-semibold text-text-primary">
                              {row.label}
                            </td>
                            <td className="px-4 py-3">
                              <TextInput
                                className="w-32 font-mono"
                                value={currentVal}
                                placeholder="Nhập giá trị"
                                aria-label={`Kết quả ${row.label}`}
                                onChange={(event) =>
                                  setMetricValues((prev) => ({
                                    ...prev,
                                    [row.key]: event.target.value,
                                  }))
                                }
                              />
                            </td>
                            <td className="mono-data px-4 py-3 text-text-secondary">
                              {row.unit || "—"}
                            </td>
                            <td className="mono-data px-4 py-3 text-text-secondary">
                              {row.range}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`caption-meta inline-flex rounded-full px-2.5 py-0.5 font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <TextArea
              id="cls-quantitative-result"
              label="Kết quả định lượng"
              rows={5}
              maxLength={MAX_RESULT_LENGTH}
              disabled={!canEdit || saving}
              value={quantitativeResult}
              placeholder="VD: WBC 7.4 10^9/L, Hb 13.8 g/dL, Glucose 5.2 mmol/L..."
              onChange={(event) => {
                setQuantitativeResult(event.target.value);
                setError("");
              }}
              hint={`${quantitativeResult.length}/${MAX_RESULT_LENGTH} ký tự`}
            />
            <TextArea
              id="cls-qualitative-conclusion"
              label={
                detail.serviceType === "IMAGING"
                  ? "Mô tả hình ảnh / Kết luận của KTV"
                  : "Mô tả / Kết luận chuyên môn của KTV"
              }
              rows={5}
              maxLength={MAX_RESULT_LENGTH}
              disabled={!canEdit || saving}
              value={qualitativeConclusion}
              placeholder="Nhập nhận xét chuyên môn và kết luận cận lâm sàng..."
              onChange={(event) => {
                setQualitativeConclusion(event.target.value);
                setError("");
              }}
              hint={`${qualitativeConclusion.length}/${MAX_RESULT_LENGTH} ký tự`}
            />
          </div>
          </ResultSection>
        )}

        {!readOnlySummaryOnly && (
          <ResultSection
            title="Tệp đính kèm"
            description="Hỗ trợ PDF, JPEG, PNG, DICOM (.dcm)."
          >
            {(detail.requiresMediaAttachment ||
              worklistItem.requiresMediaAttachment) &&
              detail.attachments.length === 0 && (
                <div className="mb-4">
                  <Notice tone="info">
                    Dịch vụ này được cấu hình khuyến nghị đính kèm hình ảnh /
                    tệp kết quả (PDF, JPEG, PNG, DICOM). Vui lòng tải tệp lên
                    nếu có trước khi hoàn tất.
                  </Notice>
                </div>
              )}
            <label
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-strong bg-canvas px-6 py-8 text-center transition-colors ${
                !canEdit || isUploading
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:border-brand-primary hover:bg-brand-surface"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="sr-only"
                accept=".pdf,.jpg,.jpeg,.png,.dcm,application/pdf,image/jpeg,image/png,application/dicom"
                disabled={!canEdit || isUploading}
                onChange={(event) =>
                  void handleFileChange(event.target.files?.[0])
                }
              />
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-surface text-brand-deep">
                <Upload
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              </span>
              <span className="heading-card mt-3 text-text-primary">
                Tải lên tệp PDF / Ảnh / DICOM
              </span>
            </label>

            {uploadState && (
              <div
                role="status"
                className="rounded-xl border border-brand-primary/30 bg-brand-surface/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="heading-card truncate text-text-primary">
                      Đang tải lên: {uploadState.fileName}
                    </p>
                    <p className="caption-meta mt-1 text-text-secondary">
                      {uploadState.progress.percent}% · Phần{" "}
                      {uploadState.progress.completedParts}/
                      {uploadState.progress.totalParts} (
                      {formatFileSize(uploadState.progress.uploadedBytes)} /{" "}
                      {formatFileSize(uploadState.progress.totalBytes)})
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={handleAbortUpload}
                  >
                    Hủy tải lên
                  </Button>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-border-subtle">
                  <div
                    className="h-full bg-brand-primary transition-all"
                    style={{ width: `${uploadState.progress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {downloadFallback && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/30 bg-info-bg p-3 text-sm text-info"
              >
                <span>
                  Trình duyệt chặn mở tab mới cho{" "}
                  <strong>{downloadFallback.fileName}</strong>:
                </span>
                <a
                  href={downloadFallback.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  Mở tệp bằng liên kết đã ký
                </a>
              </div>
            )}

            {detail.attachments.length === 0 ? (
              <p className="body-clinical rounded-lg border border-border-subtle bg-canvas p-4 text-text-muted">
                Chưa có tệp kết quả đính kèm nào.
              </p>
            ) : (
              <ul className="space-y-3" aria-label="Danh sách tệp đính kèm">
                {detail.attachments.map((attachment) => {
                  const isImage = attachment.mimeType.startsWith("image/");
                  const busy = busyAttachmentId === attachment.attachmentId;
                  return (
                    <li
                      key={attachment.attachmentId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface p-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
                          {isImage ? (
                            <FileImage
                              aria-hidden="true"
                              strokeWidth={1.75}
                              className="h-5 w-5"
                            />
                          ) : (
                            <FileText
                              aria-hidden="true"
                              strokeWidth={1.75}
                              className="h-5 w-5"
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="heading-card truncate text-text-primary">
                            {attachment.fileName}
                          </div>
                          <div className="caption-meta mt-0.5 text-text-muted">
                            {attachment.mimeType} ·{" "}
                            {formatFileSize(attachment.sizeBytes)} ·{" "}
                            {formatDateTime(attachment.uploadedAt)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busy || isUploading}
                          onClick={() => void handleDownloadAttachment(attachment)}
                        >
                          <Download aria-hidden="true" className="h-4 w-4" />
                          Xem / Tải
                        </Button>
                        {canEdit && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy || isUploading}
                            aria-label={`Xóa tệp ${attachment.fileName}`}
                            onClick={() => void handleDeleteAttachment(attachment)}
                          >
                            <X aria-hidden="true" className="h-4 w-4" />
                            Xóa
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </ResultSection>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[var(--z-dropdown)] border-t border-border-subtle bg-surface/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={isUploading || saving}
            onClick={onBack}
          >
            Quay lại hàng đợi
          </Button>
          {!readOnlySummaryOnly && (
            <Button
              type="button"
              variant="success"
              disabled={!canEdit || saving || isUploading}
              onClick={() => void handleSaveResult()}
            >
              <Check
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
              {isCompleted
                ? "Dịch vụ đã hoàn tất"
                : saving
                  ? "Đang lưu kết quả…"
                  : "Lưu & Hoàn tất dịch vụ"}
            </Button>
          )}
        </div>
      </div>

      {toast.node}
    </main>
  );
}

function ResultSection({
  number,
  title,
  description,
  children,
}: {
  number?: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
      <div className="flex items-start gap-4 border-b border-border-subtle p-5">
        {number && (
          <span className="mono-data flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface font-bold text-brand-deep">
            {number}
          </span>
        )}
        <div>
          <h2 className="heading-section text-text-primary">{title}</h2>
          {description && (
            <p className="caption-meta mt-1 text-text-muted">{description}</p>
          )}
        </div>
      </div>
      <div className="space-y-5 p-5">{children}</div>
    </section>
  );
}

function ReadOnlyDatum({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border-subtle bg-canvas p-4">
      <div className="caption-meta font-medium text-text-muted">{label}</div>
      <div className="mt-1 font-semibold text-text-primary">{value}</div>
    </div>
  );
}
