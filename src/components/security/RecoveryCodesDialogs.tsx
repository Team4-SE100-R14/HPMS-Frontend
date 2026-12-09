import { useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import { getDetailedErrorMessage } from "@/services/apiError";
import { authService } from "@/services/authService";
import { SecurityDialog as Modal } from "./SecurityDialog";

type SecondFactorMode = "totp" | "recovery";

export interface RecoveryConfirmDialogProps {
  onClose: () => void;
  onRegenerated: (codes: string[]) => void;
}

export function RecoveryConfirmDialog({
  onClose,
  onRegenerated,
}: RecoveryConfirmDialogProps) {
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<SecondFactorMode>("totp");
  const [otp, setOtp] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const isSecondFactorValid =
    mode === "totp" ? /^\d{6}$/.test(otp) : recoveryCode.length === 10;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !password || !isSecondFactorValid) return;

    setSubmitting(true);
    setError("");
    try {
      const response =
        mode === "totp"
          ? await authService.regenerateRecoveryCodes({
              currentPassword: password,
              code: otp,
            })
          : await authService.regenerateRecoveryCodes({
              currentPassword: password,
              recoveryCode,
            });
      onRegenerated(response.recoveryCodes);
    } catch (err) {
      setError(getDetailedErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Tạo lại mã khôi phục dự phòng"
      description="Xác nhận mật khẩu hiện tại và một yếu tố xác thực thứ hai trước khi cấp bộ mã mới."
      dismissible={!submitting}
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Hủy bỏ
          </Button>
          <Button
            type="submit"
            form="recovery-confirm-form"
            disabled={!password || !isSecondFactorValid || submitting}
          >
            {submitting ? "Đang tạo mã…" : "Xác thực & Tạo mã mới"}
          </Button>
        </>
      }
    >
      <form
        id="recovery-confirm-form"
        noValidate
        className="space-y-5"
        onSubmit={handleSubmit}
      >
        <PasswordInput
          id="regenerate-current-password"
          label="Mật khẩu hiện tại"
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError("");
          }}
          required
          disabled={submitting}
        />

        {mode === "totp" ? (
          <TextInput
            id="regenerate-totp-code"
            label="Mã xác thực 6 chữ số từ Authenticator"
            value={otp}
            onChange={(event) => {
              setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
              setError("");
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            disabled={submitting}
            placeholder="000000"
            className="font-mono tracking-widest"
          />
        ) : (
          <TextInput
            id="regenerate-recovery-code"
            label="Mã khôi phục dự phòng còn hiệu lực (10 ký tự)"
            value={recoveryCode}
            onChange={(event) => {
              setRecoveryCode(
                event.target.value
                  .replace(/[^a-zA-Z0-9]/g, "")
                  .toUpperCase()
                  .slice(0, 10),
              );
              setError("");
            }}
            autoComplete="off"
            maxLength={10}
            required
            disabled={submitting}
            placeholder="VD: ABCDEF2345"
            className="font-mono tracking-wider"
          />
        )}

        <div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setMode((prev) => (prev === "totp" ? "recovery" : "totp"));
              setOtp("");
              setRecoveryCode("");
              setError("");
            }}
            className="cursor-pointer text-sm font-medium text-brand-deep hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mode === "totp"
              ? "Không có ứng dụng Authenticator? Dùng mã khôi phục còn hiệu lực"
              : "Quay lại xác thực bằng mã 6 chữ số"}
          </button>
        </div>
      </form>

      <Notice tone="warning">
        Bộ mã mới sẽ thay thế toàn bộ mã khôi phục cũ, kể cả các mã chưa sử
        dụng.
      </Notice>

      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}
