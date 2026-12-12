import { useId, useState } from "react";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button, { type ButtonProps } from "@/components/ui/Button";
import { AlertCircle, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { getErrorMessage } from "@/services/apiError";

export interface ConfirmAccountActionModalProps {
  title: string;
  description: string;
  warning?: string;
  confirmLabel: string;
  confirmVariant?: ButtonProps["variant"];
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmAccountActionModal({
  title,
  description,
  warning,
  confirmLabel,
  confirmVariant = "primary",
  onClose,
  onConfirm,
}: ConfirmAccountActionModalProps) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (err) {
      setBusy(false);
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal titleId={titleId} onClose={onClose} dismissible={!busy} widthClass="max-w-md">
      <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-6 py-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
            <AlertCircle aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
          </div>
          <h2
            id={titleId}
            className="pt-1 font-heading text-base font-semibold text-text-primary"
          >
            {title}
          </h2>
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

      <div className="space-y-4 p-6">
        <p className="text-sm leading-relaxed text-text-secondary">
          {description}
        </p>
        {warning && <SecurityAlert tone="warning">{warning}</SecurityAlert>}
        {error && <SecurityAlert tone="danger">{error}</SecurityAlert>}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          Hủy bỏ
        </Button>
        <Button
          type="button"
          variant={confirmVariant}
          data-initial-focus
          disabled={busy}
          onClick={handleConfirm}
        >
          {busy ? "Đang xử lý…" : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export default ConfirmAccountActionModal;

