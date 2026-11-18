import { useEffect, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import {
  matchesPatientRecoveryIdentity,
  PATIENT_CCCD,
  PATIENT_ID,
  PATIENT_PHONE,
  savePatientPassword,
  SMS_TEST_CODE,
  validPassword,
} from "@/utils/patientPassword";

export default function PatientPasswordReset({
  onClose,
}: {
  onClose: () => void;
}) {
  const [step, setStep] = useState<"identity" | "otp" | "password" | "success">(
    "identity",
  );
  const [identity, setIdentity] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [verifiedUntil, setVerifiedUntil] = useState(0);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (step !== "success") return;
    const timer = window.setTimeout(onClose, 2500);
    return () => window.clearTimeout(timer);
  }, [step, onClose]);

  const send = () => {
    setDeadline(Date.now() + 120000);
    setNow(Date.now());
    setOtp("");
    setError("");
    setStep("otp");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (step === "identity") {
      if (!matchesPatientRecoveryIdentity(identity, phone)) {
        setError(
          "Không thể xác minh thông tin bệnh nhân và số điện thoại đăng ký.",
        );
        return;
      }
      send();
    } else if (step === "otp") {
      if (Date.now() >= deadline) {
        setError("Mã OTP đã hết hạn. Vui lòng gửi lại mã.");
        return;
      }
      if (otp !== SMS_TEST_CODE) {
        setError("Mã OTP không chính xác.");
        return;
      }
      setVerifiedUntil(Date.now() + 120000);
      setStep("password");
    } else if (step === "password") {
      if (Date.now() >= verifiedUntil) {
        setError("Xác thực đã hết hạn. Vui lòng yêu cầu mã OTP mới.");
        setStep("otp");
        setDeadline(0);
        return;
      }
      if (!validPassword(password)) {
        setError(
          "Mật khẩu cần ít nhất 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.",
        );
        return;
      }
      if (password !== confirm) {
        setError("Mật khẩu xác nhận không khớp.");
        return;
      }
      try {
        await savePatientPassword(password);
        setPassword("");
        setConfirm("");
        setStep("success");
      } catch {
        setError("Không thể lưu mật khẩu trên trình duyệt. Vui lòng thử lại.");
      }
    }
  };

  return (
    <Modal titleId="reset-title" onClose={onClose} widthClass="max-w-lg">
      <div className="border-b border-border-subtle p-6">
        <h2 id="reset-title" className="heading-section text-text-primary">
          Đặt lại mật khẩu bệnh nhân
        </h2>
        <p className="caption-meta mt-1.5 text-text-muted">
          Prototype: SMS được mô phỏng trên trình duyệt.
        </p>
      </div>
      <form onSubmit={submit}>
        <div className="space-y-4 p-6">
          {step === "identity" && (
            <>
              <p className="caption-meta text-text-muted">
                Dữ liệu minh họa:{" "}
                <strong className="mono-data">{PATIENT_ID}</strong> hoặc CCCD{" "}
                <strong className="mono-data">{PATIENT_CCCD}</strong>; SĐT{" "}
                <strong className="mono-data">{PATIENT_PHONE}</strong>.
              </p>
              <TextInput
                label="Mã bệnh nhân hoặc số CCCD"
                placeholder="VD: BN-26-0001 hoặc 079123456789"
                value={identity}
                onChange={(e) => setIdentity(e.target.value)}
                required
                autoComplete="off"
              />
              <TextInput
                label="Số điện thoại đăng ký"
                placeholder="VD: 0901234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                type="tel"
                autoComplete="tel"
              />
            </>
          )}
          {step === "otp" && (
            <>
              <p className="body-clinical text-text-secondary">
                Mã SMS gửi đến số ******4567. Mã kiểm thử:{" "}
                <strong className="mono-data text-brand-deep">
                  {SMS_TEST_CODE}
                </strong>
                .
              </p>
              <p role="timer" className="body-clinical text-text-secondary">
                Hiệu lực OTP: <strong className="mono-data">{seconds}</strong>{" "}
                giây
              </p>
              <TextInput
                label="Mã OTP SMS 6 chữ số"
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                className="font-mono tracking-[0.2em]"
                required
              />
              <Button variant="ghost" disabled={seconds > 0} onClick={send}>
                Gửi lại mã OTP
              </Button>
            </>
          )}
          {step === "password" && (
            <>
              <p className="caption-meta text-text-muted">
                Ít nhất 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.
              </p>
              <PasswordInput
                label="Mật khẩu mới"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
              <PasswordInput
                label="Xác nhận mật khẩu mới"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
              />
            </>
          )}
          {step === "success" && (
            <p
              role="status"
              className="body-clinical font-semibold text-normal"
            >
              Đặt lại mật khẩu thành công. Đang trở về màn hình đăng nhập…
            </p>
          )}
          {error && (
            <p role="alert" className="body-clinical text-critical">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle p-4">
          <Button variant="ghost" onClick={onClose}>
            {step === "success" ? "Về đăng nhập" : "Hủy"}
          </Button>
          {step !== "success" && (
            <Button type="submit">
              {step === "identity"
                ? "Gửi mã OTP"
                : step === "otp"
                  ? "Xác minh OTP"
                  : "Lưu mật khẩu mới"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
