import { useId, useState, type FormEvent } from "react";
import {
  SecurityAlert,
  SecurityDialogHeader,
} from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { TextArea } from "@/components/ui/TextInput";
import { getErrorMessage } from "@/services/apiError";
import type { AuthUser } from "@/types/account";

export interface MfaResetTarget {
  type: "staff" | "patient";
  code: string;
  fullName: string;
  subtitle?: string;
  mfaEnrolled: boolean;
  recoveryCodesRemaining: number;
  isSelf?: boolean;
}

const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 500;

export default function AdminMfaResetModal({
  actor,
  target,
  onClose,
  onConfirm,
}: {
  actor: AuthUser;
  target: MfaResetTarget;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const selfReset = Boolean(target.isSelf);
  const trimmedReason = reason.trim();
  const canSubmit =
    !busy &&
    !selfReset &&
    actor.role === "admin" &&
    trimmedReason.length >= MIN_REASON_LENGTH &&
    reason.length <= MAX_REASON_LENGTH;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm(trimmedReason);
    } catch (failure) {
      setBusy(false);
      setError(getErrorMessage(failure));
    }
  };

  const targetTitle =
    target.type === "staff" ? "Nhân viên y tế" : "Bệnh nhân";
  const codeLabel =
    target.type === "staff" ? "Mã nhân viên" : "Mã bệnh nhân";

  return (
    <Modal titleId={titleId} onClose={onClose} dismissible={!busy}>
      <SecurityDialogHeader
        titleId={titleId}
        title="Đặt lại xác thực đa yếu tố (Administrative MFA Reset)"
        onClose={onClose}
        disabled={busy}
      />
      <form onSubmit={submit}>
        <div className="space-y-5 p-6">
          <div className="space-y-2 rounded-lg border border-border-subtle bg-subsurface p-4 text-sm leading-relaxed text-text-secondary">
            <p>
              <strong>{targetTitle}:</strong> {target.fullName}
            </p>
            <p>
              <strong>{codeLabel}:</strong>{" "}
              <span className="font-mono font-semibold text-brand-deep">
                {target.code}
              </span>
              {target.subtitle ? ` | ${target.subtitle}` : ""}
            </p>
            <p>
              <strong>Trạng thái MFA hiện tại:</strong>{" "}
              {target.mfaEnrolled ? "Đã thiết lập" : "Chưa thiết lập"} (
              {target.recoveryCodesRemaining} mã khôi phục còn lại)
            </p>
          </div>
          <SecurityAlert tone="warning">
            Hành động này sẽ xóa toàn bộ khóa bí mật TOTP và hủy bỏ mọi mã phục
            hồi còn lại. Toàn bộ phiên làm việc trên mọi thiết bị sẽ bị chấm dứt
            ngay lập tức. Người dùng sẽ bắt buộc thiết lập lại MFA từ đầu ở lần
            đăng nhập tiếp theo.
          </SecurityAlert>
          {selfReset && (
            <SecurityAlert tone="danger">
              Quản trị viên không thể tự đặt lại MFA cho chính mình (Self-Reset
              Denial). Phải do một Quản trị viên khác thực hiện.
            </SecurityAlert>
          )}
          <div>
            <label
              htmlFor="mfa-reset-reason"
              className="mb-2 block text-sm font-medium text-text-secondary"
            >
              Lý do quản trị viên đặt lại MFA (Bắt buộc tối thiểu{" "}
              {MIN_REASON_LENGTH} ký tự)
            </label>
            <TextArea
              id="mfa-reset-reason"
              data-initial-focus
              rows={4}
              minLength={MIN_REASON_LENGTH}
              maxLength={MAX_REASON_LENGTH}
              required
              value={reason}
              disabled={selfReset || busy}
              onChange={(event) => {
                setReason(event.target.value);
                setError("");
              }}
              placeholder="Nhập lý do xác minh danh tính trực tiếp ngoại tuyến, vd: Người dùng mất điện thoại, đã đối chiếu giấy tờ tùy thân và yêu cầu thiết lập lại"
              aria-describedby="mfa-reason-count"
            />
            <p
              id="mfa-reason-count"
              className="mt-2 text-right font-mono text-xs text-text-muted"
            >
              {reason.length} / {MAX_REASON_LENGTH} ký tự
            </p>
          </div>
          {error && <SecurityAlert tone="danger">{error}</SecurityAlert>}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Hủy bỏ
          </Button>
          <Button
            type="submit"
            variant="destructive"
            disabled={!canSubmit}
          >
            {busy
              ? "Đang đặt lại…"
              : "Xác nhận đặt lại MFA & Hủy phiên làm việc"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
