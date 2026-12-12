import { useId, useState, type FormEvent } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import { Lock, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { TextArea } from "@/components/ui/TextInput";
import { getErrorMessage } from "@/services/apiError";

export interface AccountLockModalProps {
  accountType: "staff" | "patient";
  accountCode: string;
  fullName: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const MAX_REASON_LENGTH = 500;

export function AccountLockModal({
  accountType,
  accountCode,
  fullName,
  onClose,
  onConfirm,
}: AccountLockModalProps) {
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const trimmed = reason.trim();
  const canSubmit = !busy && trimmed.length > 0 && reason.length <= MAX_REASON_LENGTH;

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

  const label = accountType === "staff" ? "Mã nhân viên" : "Mã bệnh nhân";

  return (
    <Modal titleId={titleId} onClose={onClose} dismissible={!busy} widthClass="max-w-lg">
      <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-6 py-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-critical-bg text-critical">
            <Lock aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
          </div>
          <div>
            <h2
              id={titleId}
              className="font-heading text-lg font-semibold text-text-primary"
            >
              Khóa tài khoản {accountType === "staff" ? "nhân viên" : "bệnh nhân"}
            </h2>
            <p className="mt-1 text-xs text-text-muted">
              Hành động sẽ vô hiệu hóa đăng nhập và thu hồi toàn bộ phiên đang hoạt động.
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

      <form onSubmit={handleSubmit}>
        <div className="space-y-4 p-6">
          <div className="space-y-1.5 rounded-lg border border-border-subtle bg-subsurface p-4 text-sm text-text-secondary">
            <p>
              <strong>Họ và tên:</strong> {fullName}
            </p>
            <p>
              <strong>{label}:</strong>{" "}
              <span className="font-mono font-semibold text-brand-deep">
                {accountCode}
              </span>
            </p>
          </div>

          <SecurityAlert tone="warning">
            Tài khoản bị khóa sẽ bị đăng xuất khỏi mọi thiết bị ngay lập tức và
            không thể đăng nhập lại cho đến khi được Quản trị viên mở khóa.
          </SecurityAlert>

          <div>
            <label
              htmlFor="account-lock-reason"
              className="mb-2 block text-sm font-medium text-text-secondary"
            >
              Lý do khóa tài khoản <span className="text-critical">*</span>
            </label>
            <TextArea
              id="account-lock-reason"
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
              placeholder="Ví dụ: Nhân sự tạm nghỉ công tác / nghi ngờ lộ thông tin đăng nhập (tránh ghi dữ liệu nhạy cảm cá nhân)..."
            />
            <p className="mt-1.5 text-right font-mono text-xs text-text-muted">
              {reason.length} / {MAX_REASON_LENGTH} ký tự
            </p>
          </div>

          {error && <SecurityAlert tone="danger">{error}</SecurityAlert>}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Hủy bỏ
          </Button>
          <Button type="submit" variant="destructive" disabled={!canSubmit}>
            {busy ? "Đang khóa tài khoản…" : "Xác nhận khóa tài khoản"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default AccountLockModal;

