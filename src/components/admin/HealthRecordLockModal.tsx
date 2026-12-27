import { useId, useState, type FormEvent } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import { ShieldAlert, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { TextArea } from "@/components/ui/TextInput";
import { getErrorMessage } from "@/services/apiError";

export interface HealthRecordLockModalProps {
  patientCode: string;
  fullName: string;
  healthRecordId?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const MAX_REASON_LENGTH = 500;

export function HealthRecordLockModal({
  patientCode,
  fullName,
  healthRecordId,
  onClose,
  onConfirm,
}: HealthRecordLockModalProps) {
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const trimmed = reason.trim();
  const canSubmit =
    !busy && trimmed.length > 0 && trimmed.length <= MAX_REASON_LENGTH;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm(trimmed);
    } catch (err) {
      setBusy(false);
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      dismissible={!busy}
      widthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="flex max-h-[85vh] flex-col">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border-subtle px-6 py-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-critical-bg text-critical">
              <ShieldAlert
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-5 w-5"
              />
            </div>
            <div>
              <h2
                id={titleId}
                className="font-heading text-lg font-semibold text-text-primary"
              >
                Khóa vĩnh viễn hồ sơ sức khỏe
              </h2>
              <p className="mt-1 text-xs text-text-muted">
                Chuyển hồ sơ sức khỏe trọn đời sang chế độ chỉ đọc để lưu trữ lâu dài.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng hộp thoại"
            className="cursor-pointer rounded-md p-1.5 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary disabled:opacity-40"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
          <div className="space-y-1.5 rounded-lg border border-border-subtle bg-subsurface p-4 text-sm text-text-secondary">
            <p>
              <strong>Bệnh nhân:</strong> {fullName}
            </p>
            <p>
              <strong>Mã bệnh nhân:</strong>{" "}
              <span className="font-mono font-semibold text-brand-deep">
                {patientCode}
              </span>
            </p>
            {healthRecordId && (
              <p>
                <strong>Mã hồ sơ sức khỏe:</strong>{" "}
                <span className="font-mono font-semibold text-text-primary">
                  {healthRecordId}
                </span>
              </p>
            )}
          </div>

          <SecurityAlert tone="danger">
            Hành động này là <strong>một chiều và không thể mở khóa lại</strong>.
            Sau khi khóa, hệ thống sẽ chặn tiếp nhận lượt khám mới, nhập viện mới
            và mọi thao tác thêm/chỉnh sửa dị ứng hay tiền sử bệnh lý; toàn bộ dữ
            liệu lịch sử vẫn được giữ ở chế độ chỉ đọc.
          </SecurityAlert>

          <div>
            <label
              htmlFor="health-record-lock-reason"
              className="mb-2 block text-sm font-medium text-text-secondary"
            >
              Lý do khóa hồ sơ sức khỏe <span className="text-critical">*</span>
            </label>
            <TextArea
              id="health-record-lock-reason"
              data-initial-focus
              rows={3}
              maxLength={MAX_REASON_LENGTH}
              required
              disabled={busy}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setError("");
              }}
              placeholder="Ví dụ: Bệnh nhân đã tử vong / đóng hồ sơ trùng lặp sau đối chiếu (tránh ghi thông tin nhạy cảm thừa)..."
            />
            <p className="mt-1.5 text-right font-mono text-xs text-text-muted">
              {reason.length} / {MAX_REASON_LENGTH} ký tự
            </p>
          </div>

          {error && <SecurityAlert tone="danger">{error}</SecurityAlert>}
        </div>

        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Hủy bỏ
          </Button>
          <Button type="submit" variant="destructive" disabled={!canSubmit}>
            {busy ? "Đang khóa hồ sơ…" : "Xác nhận khóa hồ sơ"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default HealthRecordLockModal;
