import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import { TotpCodeInput } from "@/components/auth/TotpCodeInput";
import { PATHS } from "@/router/paths";
import { SMS_OTP_VALIDITY_SECONDS } from "@/utils/totp";
import {
  checkPasswordRules,
  getPhoneError,
  getRequiredFieldError,
  isSixDigitCode,
  isStrongPassword,
} from "@/utils/validation";

type ResetStep = "identify" | "otp" | "password" | "done";

const STEPS: { key: ResetStep; label: string }[] = [
  { key: "identify", label: "Định danh" },
  { key: "otp", label: "Mã OTP qua SMS" },
  { key: "password", label: "Mật khẩu mới" },
];

const STEP_ORDER: ResetStep[] = ["identify", "otp", "password"];

/**
 * Patient / Relative self-service password reset.
 * SRS UC-AUTH-01 branch 6: match BN-YY-xxxx or SoCCCD plus the phone number on the
 * demographic profile, send a 6-digit SMS OTP valid for 120s, then set the new password.
 */
export function PatientPasswordResetFlow() {
  const [step, setStep] = useState<ResetStep>("identify");
  const [identifier, setIdentifier] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [resent, setResent] = useState(false);

  const identifierError = getRequiredFieldError(
    identifier,
    "Mã bệnh nhân hoặc số CCCD",
  );
  const phoneError = phone.trim()
    ? getPhoneError(phone)
    : getRequiredFieldError(phone, "Số điện thoại đã đăng ký");
  const mismatch = !!confirm && password !== confirm;

  const submitIdentify = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // UI milestone: identity matching and SMS dispatch belong to the backend.
    if (!identifierError && !phoneError) setStep("otp");
  };

  const submitOtp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSixDigitCode(otp)) setStep("password");
  };

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isStrongPassword(password) && password === confirm) setStep("done");
  };

  return (
    <div className="space-y-6">
      {step !== "done" && (
        <ol
          className="flex flex-wrap gap-2"
          aria-label="Các bước đặt lại mật khẩu"
        >
          {STEPS.map(({ key, label }) => {
            const currentIndex = STEP_ORDER.indexOf(step);
            const stepIndex = STEP_ORDER.indexOf(key);
            const active = step === key;
            const finished = currentIndex > stepIndex;
            return (
              <li
                key={key}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 label-ui ${
                  active
                    ? "border-brand-primary bg-brand-surface text-brand-deep"
                    : finished
                      ? "border-border-subtle bg-surface text-normal"
                      : "border-border-subtle bg-surface text-text-muted"
                }`}
              >
                {finished ? (
                  <Icon name="check" className="h-3.5 w-3.5" />
                ) : null}
                {label}
              </li>
            );
          })}
        </ol>
      )}

      {step === "identify" && (
        <form onSubmit={submitIdentify} className="space-y-5" noValidate>
          <TextInput
            label="Mã bệnh nhân hoặc số CCCD"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="BN-26-0001 hoặc 079123456789"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            error={identifier ? identifierError : undefined}
            required
            hint="Dùng đúng định danh trong hồ sơ sức khỏe; hệ thống đối chiếu với danh bạ bệnh nhân."
          />
          <TextInput
            label="Số điện thoại đã đăng ký trong hồ sơ"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0901 234 561"
            autoComplete="tel"
            error={phone ? phoneError : undefined}
            required
            hint={`Mã OTP 6 chữ số sẽ được gửi qua tin nhắn tới số này, hiệu lực ${SMS_OTP_VALIDITY_SECONDS} giây.`}
          />
          <Button
            type="submit"
            fullWidth
            icon="phone"
            disabled={!!identifierError || !!phoneError}
          >
            Gửi mã OTP
          </Button>
          <Alert tone="info">
            Số điện thoại trong hồ sơ không còn sử dụng được? Khi đó phải nhờ
            Quản trị viên xác minh trực tiếp — tài liệu chưa quy định luồng đổi
            số cho bệnh nhân.
          </Alert>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={submitOtp} className="space-y-5" noValidate>
          <div>
            <p className="mb-4 label-ui text-text-secondary">
              Nhập mã OTP 6 chữ số trong tin nhắn
            </p>
            <TotpCodeInput
              value={otp}
              onChange={setOtp}
              groupLabel="Mã OTP 6 chữ số gửi qua tin nhắn"
              describedBy="otp-validity-hint"
            />
          </div>
          <p
            id="otp-validity-hint"
            className="caption-meta text-center text-text-muted"
          >
            Mã chỉ có giá trị {SMS_OTP_VALIDITY_SECONDS} giây.{" "}
            {resent
              ? "Đã gửi lại mã (minh họa)."
              : "Giai đoạn giao diện: chưa có tin nhắn thật."}
          </p>
          <Button
            type="submit"
            fullWidth
            icon="shield"
            disabled={!isSixDigitCode(otp)}
          >
            Xác nhận mã OTP
          </Button>
          <div className="flex justify-center gap-4">
            <button
              type="button"
              onClick={() => setResent(true)}
              className="label-ui text-brand-deep hover:underline"
            >
              Gửi lại mã
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("identify");
                setOtp("");
                setResent(false);
              }}
              className="label-ui text-brand-deep hover:underline"
            >
              Đổi số điện thoại
            </button>
          </div>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={submitPassword} className="space-y-5" noValidate>
          <PasswordInput
            label="Mật khẩu mới"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            required
          />
          <ul
            className="grid gap-1.5 sm:grid-cols-2"
            aria-label="Yêu cầu mật khẩu"
          >
            {checkPasswordRules(password).map(({ rule, passed }) => (
              <li
                key={rule.id}
                className={`flex items-center gap-2 caption-meta ${passed ? "text-normal" : "text-text-muted"}`}
              >
                <Icon
                  name={passed ? "check" : "alert"}
                  className="h-3.5 w-3.5 shrink-0"
                />
                {rule.label}
              </li>
            ))}
          </ul>
          <PasswordInput
            label="Nhập lại mật khẩu mới"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            error={mismatch ? "Mật khẩu nhập lại không khớp." : undefined}
            required
          />
          <Button
            type="submit"
            fullWidth
            icon="key"
            disabled={!isStrongPassword(password) || password !== confirm}
          >
            Đổi mật khẩu
          </Button>
          <Alert tone="info">
            Đổi xong, mọi phiên đăng nhập cũ bị vô hiệu hóa và thao tác được ghi
            vào nhật ký kiểm toán.
          </Alert>
        </form>
      )}

      {step === "done" && (
        <div className="space-y-5">
          <Alert tone="success" title="Mật khẩu đã được đổi">
            Đăng nhập bằng mật khẩu mới. Nếu tài khoản chưa bật TOTP, hệ thống
            sẽ đưa bạn tới màn hình thiết lập ở lần đăng nhập kế tiếp.
          </Alert>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variant="secondary" onClick={() => setStep("identify")}>
              Đặt lại cho tài khoản khác
            </Button>
            <Link
              to={PATHS.AUTH.LOGIN}
              className="inline-flex items-center justify-center rounded-lg px-4 py-2.5 heading-card text-text-secondary transition-colors hover:bg-subsurface"
            >
              Quay lại đăng nhập
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default PatientPasswordResetFlow;
