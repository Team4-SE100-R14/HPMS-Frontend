import { useId, useState } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import { Check, Copy, KeyRound } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";

export interface TemporaryPasswordModalProps {
  title: string;
  accountCode: string;
  accountLabel: string;
  fullName: string;
  temporaryPassword: string;
  description?: string;
  onClose: () => void;
}

export function TemporaryPasswordModal({
  title,
  accountCode,
  accountLabel,
  fullName,
  temporaryPassword,
  description,
  onClose,
}: TemporaryPasswordModalProps) {
  const titleId = useId();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  const handleCopy = async () => {
    setCopyError("");
    try {
      if (!navigator.clipboard?.writeText) {
        setCopyError("Trình duyệt không hỗ trợ sao chép tự động. Vui lòng bôi đen và sao chép thủ công.");
        return;
      }
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
    } catch {
      setCopyError("Không thể sao chép tự động. Vui lòng bôi đen mật khẩu và sao chép thủ công.");
    }
  };

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      dismissible={false}
      widthClass="max-w-lg"
    >
      <div className="flex items-start gap-3 border-b border-border-subtle px-6 py-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
          <KeyRound aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            className="font-heading text-lg font-semibold text-text-primary"
          >
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-xs text-text-muted">{description}</p>
          )}
        </div>
      </div>

      <div className="space-y-4 p-6">
        <div className="space-y-1.5 rounded-lg border border-border-subtle bg-subsurface p-4 text-sm text-text-secondary">
          <p>
            <strong>Họ và tên:</strong> {fullName}
          </p>
          <p>
            <strong>{accountLabel}:</strong>{" "}
            <span className="font-mono font-semibold text-brand-deep">
              {accountCode}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-brand-primary/30 bg-brand-surface/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-deep">
            Mật khẩu tạm thời (cấp bởi máy chủ)
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <code
              data-testid="temporary-password-value"
              className="select-all rounded-lg border border-border-subtle bg-surface px-3 py-2 font-mono text-base font-bold tracking-wider text-text-primary"
            >
              {temporaryPassword}
            </code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopy}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-normal" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Sao chép mật khẩu
                </>
              )}
            </Button>
          </div>
          {copyError && (
            <p role="alert" className="mt-2 text-xs text-critical">
              {copyError}
            </p>
          )}
        </div>

        <SecurityAlert tone="warning">
          Mật khẩu tạm thời này <strong>chỉ hiển thị duy nhất một lần</strong>{" "}
          và không thể xem lại sau khi đóng hộp thoại. Vui lòng bàn giao trực
          tiếp cho người dùng; hệ thống sẽ yêu cầu đổi mật khẩu ngay ở lần đăng
          nhập tiếp theo.
        </SecurityAlert>
      </div>

      <div className="flex justify-end border-t border-border-subtle bg-canvas px-6 py-4">
        <Button type="button" data-initial-focus onClick={onClose}>
          Tôi đã lưu / bàn giao mật khẩu — Đóng
        </Button>
      </div>
    </Modal>
  );
}

export default TemporaryPasswordModal;

