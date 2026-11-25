import { useState } from "react";
import Button from "@/components/ui/Button";
import {
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileImage,
  FileText,
  FlaskConical,
  X,
  Zap,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import type { ClinicalOrder } from "@/utils/clinicalWorkflow";

export default function ClinicalOrderResultModal({
  order,
  onClose,
  onAcknowledge,
}: {
  order: ClinicalOrder;
  onClose: () => void;
  onAcknowledge: (orderId: string) => void;
}) {
  const [downloadedFile, setDownloadedFile] = useState("");

  const completedCount = order.services.filter(
    (item) => item.status === "completed",
  ).length;

  const handlePreviewAttachment = (fileName: string) => {
    const content = [
      `HPMS - BẢN XEM TRƯỚC KẾT QUẢ CẬN LÂM SÀNG`,
      `Phiếu chỉ định: ${order.id}`,
      `Bệnh nhân: ${order.patient} (${order.patientId})`,
      `Bác sĩ chỉ định: ${order.doctor}`,
      `Chẩn đoán sơ bộ: ${order.preliminaryDiagnosis}`,
      `Tệp đính kèm: ${fileName}`,
      `Tóm tắt kết quả: ${order.resultSummary || "Đã hoàn tất"}`,
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName.replace(/\.(pdf|png|jpg|jpeg)$/i, "") + ".txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloadedFile(fileName);
  };

  return (
    <Modal
      titleId="cls-result-title"
      descriptionId="cls-result-desc"
      widthClass="max-w-4xl"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-brand-surface px-2.5 py-0.5 font-mono text-xs font-bold text-brand-deep">
              {order.id}
            </span>
            {order.priority === "urgent" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-critical-bg px-2.5 py-0.5 text-xs font-bold text-critical">
                <Zap aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                Khẩn (STAT)
              </span>
            )}
            {order.acknowledgedAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-normal-bg px-2.5 py-0.5 text-xs font-semibold text-normal">
                <FileCheck aria-hidden="true" strokeWidth={2} className="h-3.5 w-3.5" />
                BS đã xác nhận ({order.acknowledgedAt})
              </span>
            ) : order.status === "completed" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">
                <Clock aria-hidden="true" strokeWidth={2} className="h-3.5 w-3.5" />
                Chờ bác sĩ xác nhận đã xem
              </span>
            ) : null}
          </div>
          <h2
            id="cls-result-title"
            className="mt-2 font-display text-xl font-semibold text-text-primary"
          >
            Chi tiết Kết quả Cận lâm sàng
          </h2>
          <p id="cls-result-desc" className="mt-1 text-sm text-text-muted">
            {order.patient} (<span className="font-mono">{order.patientId}</span>) ·{" "}
            {completedCount}/{order.services.length} dịch vụ hoàn tất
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

      <div className="space-y-5 p-6">
        <div className="grid gap-3 rounded-xl border border-border-subtle bg-canvas p-4 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs text-text-muted">Bác sĩ chỉ định</div>
            <div className="mt-0.5 font-semibold text-text-primary">
              {order.doctor}
            </div>
            {order.orderedAt && (
              <div className="mt-0.5 font-mono text-xs text-text-muted">
                {order.orderedAt}
              </div>
            )}
          </div>
          <div className="sm:col-span-2">
            <div className="text-xs text-text-muted">Chẩn đoán sơ bộ</div>
            <div className="mt-0.5 font-semibold text-text-primary">
              {order.preliminaryDiagnosis}
            </div>
            {order.clinicalNote && (
              <div className="mt-1 text-xs text-text-secondary">
                Chỉ dẫn: {order.clinicalNote}
              </div>
            )}
          </div>
        </div>

        {downloadedFile && (
          <div
            role="status"
            className="rounded-lg border border-normal/20 bg-normal-bg px-4 py-2.5 text-xs font-semibold text-normal"
          >
            Đã xuất bản xem trước nội dung kết quả cho tệp {downloadedFile}.
          </div>
        )}

        <div className="space-y-4">
          {order.services.map((service) => {
            const serviceFiles = service.attachments?.length
              ? service.attachments
              : [];
            return (
              <div
                key={service.id}
                className="overflow-hidden rounded-xl border border-border-subtle bg-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-subsurface/60 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <FlaskConical
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="h-4 w-4 text-brand-deep"
                    />
                    {service.serviceCode && (
                      <span className="rounded bg-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                        {service.serviceCode}
                      </span>
                    )}
                    <span className="font-semibold text-text-primary">
                      {service.name}
                    </span>
                    {service.subGroup && (
                      <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] text-text-muted">
                        {service.subGroup}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    {service.technicianName && (
                      <span>{service.technicianName}</span>
                    )}
                    {service.completedAt && (
                      <span className="font-mono">{service.completedAt}</span>
                    )}
                  </div>
                </div>

                <div className="space-y-4 p-4">
                  {service.metrics && service.metrics.length > 0 && (
                    <div className="overflow-hidden rounded-lg border border-border-subtle">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-subsurface uppercase tracking-wide text-text-muted">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Chỉ số</th>
                            <th className="px-3 py-2 font-semibold">Kết quả</th>
                            <th className="px-3 py-2 font-semibold">Đơn vị</th>
                            <th className="px-3 py-2 font-semibold">
                              Khoảng tham chiếu
                            </th>
                            <th className="px-3 py-2 font-semibold">Đánh giá</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {service.metrics.map((metric) => (
                            <tr key={metric.key}>
                              <td className="px-3 py-2.5 font-semibold text-text-primary">
                                {metric.label}
                              </td>
                              <td
                                className={`px-3 py-2.5 font-mono font-bold ${
                                  metric.flag === "high"
                                    ? "text-critical"
                                    : metric.flag === "low"
                                      ? "text-warning"
                                      : "text-text-primary"
                                }`}
                              >
                                {metric.value}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-text-secondary">
                                {metric.unit || "—"}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-text-muted">
                                {metric.range}
                              </td>
                              <td className="px-3 py-2.5">
                                <MetricFlagBadge flag={metric.flag} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
                      {service.category === "imaging"
                        ? "Mô tả hình ảnh & Kết luận"
                        : "Nhận định của KTV"}
                    </div>
                    <div className="mt-1 rounded-lg border border-border-subtle bg-canvas p-3 text-sm leading-relaxed text-text-primary">
                      {service.resultSummary ||
                        "Chưa có mô tả kết quả chi tiết."}
                    </div>
                  </div>

                  {serviceFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {serviceFiles.map((file) => (
                        <button
                          key={file}
                          type="button"
                          onClick={() => handlePreviewAttachment(file)}
                          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-brand-primary hover:bg-brand-surface"
                        >
                          {/\.(png|jpg|jpeg|dcm)$/i.test(file) ? (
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
                          <span>{file}</span>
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
            );
          })}
        </div>

        {order.attachments.length > 0 && (
          <div className="rounded-xl border border-border-subtle bg-canvas p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-text-muted">
              Tệp đính kèm chung của phiếu ({order.attachments.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {order.attachments.map((file) => (
                <button
                  key={file}
                  type="button"
                  onClick={() => handlePreviewAttachment(file)}
                  className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:border-brand-primary hover:bg-brand-surface"
                >
                  <FileText
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-4 w-4 text-brand-deep"
                  />
                  <span>{file}</span>
                  <Download
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-3.5 w-3.5 text-text-muted"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-canvas px-6 py-4">
        <div className="text-xs text-text-muted">
          {order.acknowledgedAt
            ? `Đã xác nhận bởi ${order.acknowledgedBy || order.doctor} lúc ${order.acknowledgedAt}.`
            : "Bác sĩ cần xác nhận đã xem kết quả trước khi ký duyệt khóa phiếu khám."}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          {order.status === "completed" && !order.acknowledgedAt && (
            <Button
              variant="success"
              onClick={() => onAcknowledge(order.id)}
            >
              <CheckCircle2
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
              Xác nhận đã xem kết quả
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function MetricFlagBadge({ flag }: { flag: "normal" | "high" | "low" }) {
  if (flag === "high") {
    return (
      <span className="inline-flex rounded-full bg-critical-bg px-2 py-0.5 text-[11px] font-bold text-critical">
        Cao ↑
      </span>
    );
  }
  if (flag === "low") {
    return (
      <span className="inline-flex rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-bold text-warning">
        Thấp ↓
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-normal-bg px-2 py-0.5 text-[11px] font-semibold text-normal">
      Bình thường
    </span>
  );
}

