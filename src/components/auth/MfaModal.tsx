import { useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { NewRecoveryCodesModal } from "./RecoveryCodesModals";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import { AlertCircle, Copy, ShieldCheck, X } from "@/components/ui/Icon";
import { ApiError, getDetailedErrorMessage } from "@/services/apiError";
import { authService, clearMfaSetupCache } from "@/services/authService";
import type {
  AuthTokenResponse,
  MfaSetupResponse,
  MfaStep,
} from "@/types/auth";
import { remainingTotpSeconds } from "@/utils/totpCountdown";

const GHOST =
  "cursor-pointer rounded-lg px-4 py-2.5 font-heading text-sm font-semibold text-text-secondary transition-colors hover:bg-subsurface disabled:cursor-not-allowed";
const INPUT =
  "w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20";

function Shield() {
  return (
    <ShieldCheck aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
  );
}

export interface MfaModalProps {
  identifier: string;
  mfaToken: string;
  nextStep: MfaStep;
  onCancel: () => void;
  onAuthenticated: (tokens: AuthTokenResponse) => void;
}

export default function MfaModal({
  identifier,
  mfaToken,
  nextStep,
  onCancel,
  onAuthenticated,
}: MfaModalProps) {
  const isSetup = nextStep === "MFA_SETUP";
  const [setupData, setSetupData] = useState<MfaSetupResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [setupLoading, setSetupLoading] = useState<boolean>(isSetup);
  const [pendingTokens, setPendingTokens] = useState<AuthTokenResponse | null>(
    null,
  );
  const [recovery, setRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [setupCode, setSetupCode] = useState("");
  const [seconds, setSeconds] = useState(remainingTotpSeconds);
  const [error, setError] = useState("");
  const [sessionDead, setSessionDead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const mounted = useRef(true);
  const verifying = useRef(false);
  const titleId = isSetup ? "mfa-setup-title" : "mfa-title";

  useEffect(() => {
    mounted.current = true;
    const timer = window.setInterval(
      () => setSeconds(remainingTotpSeconds()),
      250,
    );
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!isSetup) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const res = await authService.beginMfaSetup(mfaToken);
        if (cancelled) return;
        setSetupData(res);
        try {
          const url = await QRCode.toDataURL(res.otpAuthUri, {
            width: 176,
            margin: 1,
          });
          if (!cancelled) {
            setQrDataUrl(url);
          }
        } catch {
          // User can still copy the Base32 secret manually.
        }
      } catch (err) {
        if (cancelled) return;
        if (
          err instanceof ApiError &&
          (err.errorCode === "AUTH_004" || err.status === 401)
        ) {
          setSessionDead(true);
        }
        setError(getDetailedErrorMessage(err));
      } finally {
        if (!cancelled) {
          setSetupLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isSetup, mfaToken]);

  const fillDigits = (text: string, start: number) => {
    const numbers = text.replace(/\D/g, "").slice(0, 6 - start);
    if (!numbers) return;
    const next = [...digits];
    for (let index = 0; index < numbers.length; index++) {
      next[start + index] = numbers[index];
    }
    setDigits(next);
    setError("");
    inputs.current[Math.min(start + numbers.length, 5)]?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (verifying.current || sessionDead) return;
    verifying.current = true;
    setBusy(true);
    setError("");

    try {
      let tokens: AuthTokenResponse;
      if (isSetup) {
        tokens = await authService.confirmMfaSetup(mfaToken, setupCode);
      } else if (recovery) {
        tokens = await authService.verifyRecoveryCode(
          mfaToken,
          recoveryCode.trim(),
        );
      } else {
        tokens = await authService.verifyMfa(mfaToken, digits.join(""));
      }

      if (!mounted.current) return;

      if (isSetup && tokens.recoveryCodes && tokens.recoveryCodes.length > 0) {
        setPendingTokens(tokens);
      } else {
        clearMfaSetupCache(mfaToken);
        onAuthenticated(tokens);
      }
    } catch (err) {
      if (!mounted.current) return;
      if (
        err instanceof ApiError &&
        (err.errorCode === "AUTH_004" || err.errorCode === "AUTH_006")
      ) {
        setSessionDead(true);
      }
      setError(getDetailedErrorMessage(err));
    } finally {
      verifying.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const copySecret = async () => {
    if (!setupData?.secret) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      if (mounted.current) setCopied(true);
    } catch {
      if (mounted.current) {
        setError(
          "Không thể sao chép tự động. Vui lòng chọn và sao chép khóa trong ô bên dưới.",
        );
      }
    }
  };

  const handleCancel = () => {
    if (busy || verifying.current) return;
    clearMfaSetupCache(mfaToken);
    onCancel();
  };

  if (pendingTokens?.recoveryCodes && pendingTokens.recoveryCodes.length > 0) {
    return (
      <NewRecoveryCodesModal
        codes={pendingTokens.recoveryCodes}
        username={identifier}
        onDone={() => {
          clearMfaSetupCache(mfaToken);
          onAuthenticated(pendingTokens);
        }}
      />
    );
  }

  return (
    <Modal
      titleId={titleId}
      descriptionId="mfa-description"
      onClose={handleCancel}
      dismissible={!busy}
    >
      <div className="flex items-start gap-3 border-b border-border-subtle px-6 py-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
          <Shield />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            className="font-display text-lg font-semibold text-text-primary"
          >
            {isSetup
              ? "Thiết lập ứng dụng xác thực 2 bước (MFA)"
              : "Xác thực bảo mật đa yếu tố (MFA)"}
          </h2>
          <p
            id="mfa-description"
            className="mt-1 text-xs leading-relaxed text-text-muted"
          >
            {isSetup
              ? "Quét mã QR bằng Google Authenticator hoặc Microsoft Authenticator, sau đó nhập mã 6 số để hoàn tất."
              : recovery
                ? "Nhập mã khôi phục dự phòng chưa sử dụng để đăng nhập khẩn cấp."
                : "Nhập mã 6 chữ số từ ứng dụng xác thực (Authenticator) của bạn."}
          </p>
        </div>
        <button
          type="button"
          aria-label="Quay lại đăng nhập"
          disabled={busy}
          onClick={handleCancel}
          className="cursor-pointer rounded-md p-1.5 text-text-muted hover:bg-subsurface hover:text-text-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={submit}>
        <div className="space-y-6 p-6 sm:p-8">
          {isSetup ? (
            <ol className="space-y-5">
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-surface text-sm font-semibold text-brand-deep">
                  1
                </span>
                <p className="pt-1 text-sm leading-relaxed text-text-secondary">
                  Mở ứng dụng Google Authenticator, Microsoft Authenticator hoặc
                  trình xác thực TOTP trên điện thoại.
                </p>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-surface text-sm font-semibold text-brand-deep">
                  2
                </span>
                <div className="min-w-0 flex-1 space-y-3">
                  <p className="pt-1 text-sm font-medium text-text-secondary">
                    Quét mã QR hoặc nhập khóa bí mật thủ công.
                  </p>
                  <div className="mx-auto flex h-44 w-44 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface p-2">
                    {setupLoading ? (
                      <span className="caption-meta text-text-muted">
                        Đang tạo mã QR…
                      </span>
                    ) : qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="Mã QR thiết lập ứng dụng xác thực HPMS"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="caption-meta text-center text-text-muted">
                        Dùng khóa Base32 bên dưới
                      </span>
                    )}
                  </div>
                  <label
                    htmlFor="mfa-secret"
                    className="block text-xs text-text-muted"
                  >
                    Khóa nhập thủ công trong ứng dụng (Base32)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="mfa-secret"
                      readOnly
                      value={setupData?.secret ?? ""}
                      placeholder="Đang tải khóa..."
                      onFocus={(event) => event.target.select()}
                      className={`${INPUT} min-w-0 font-mono text-xs`}
                    />
                    <button
                      type="button"
                      disabled={!setupData?.secret}
                      onClick={copySecret}
                      className={`${GHOST} flex shrink-0 items-center justify-center gap-2 border border-border-subtle`}
                    >
                      <Copy
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-4 w-4"
                      />
                      {copied ? "Đã sao chép" : "Sao chép mã"}
                    </button>
                  </div>
                  {copied && (
                    <p role="status" className="text-xs text-text-muted">
                      Đã sao chép khóa Base32 để nhập vào ứng dụng xác thực.
                    </p>
                  )}
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-surface text-sm font-semibold text-brand-deep">
                  3
                </span>
                <div className="flex-1">
                  <label
                    htmlFor="mfa-setup-code"
                    className="mb-2 block pt-1 text-sm font-medium text-text-secondary"
                  >
                    Nhập mã 6 số kiểm tra
                  </label>
                  <input
                    id="mfa-setup-code"
                    data-initial-focus
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="000000"
                    disabled={busy || sessionDead || setupLoading}
                    value={setupCode}
                    onChange={(event) => {
                      setSetupCode(
                        event.target.value.replace(/\D/g, "").slice(0, 6),
                      );
                      setError("");
                    }}
                    required
                    aria-invalid={!!error}
                    aria-describedby={error ? "mfa-error" : undefined}
                    className={`${INPUT} font-mono tracking-widest`}
                  />
                </div>
              </li>
            </ol>
          ) : recovery ? (
            <div>
              <label
                htmlFor="mfa-recovery-code"
                className="mb-2 block text-sm font-medium text-text-secondary"
              >
                Mã khôi phục dự phòng
              </label>
              <TextInput
                id="mfa-recovery-code"
                data-initial-focus
                value={recoveryCode}
                autoComplete="off"
                maxLength={10}
                disabled={busy || sessionDead}
                placeholder="VD: ABCDEF2345"
                className="font-mono tracking-wider"
                onChange={(event) => {
                  setRecoveryCode(
                    event.target.value
                      .replace(/[^a-zA-Z0-9]/g, "")
                      .toUpperCase()
                      .slice(0, 10),
                  );
                  setError("");
                }}
                required
              />
              <p className="mt-2 text-xs text-text-muted">
                Mỗi mã gồm 10 ký tự chữ/số và chỉ sử dụng một lần duy nhất
                (Single-use).
              </p>
            </div>
          ) : (
            <>
              <div className="text-center">
                <p className="mb-4 text-sm font-medium text-text-secondary">
                  Mã xác thực 6 chữ số
                </p>
                <div
                  role="group"
                  aria-label="Mã xác thực 6 chữ số"
                  className="mx-auto flex w-full max-w-sm justify-center gap-2 sm:gap-3"
                >
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(element) => {
                        inputs.current[index] = element;
                      }}
                      data-initial-focus={index === 0 ? true : undefined}
                      aria-label={`Chữ số thứ ${index + 1}`}
                      aria-invalid={!!error}
                      aria-describedby={error ? "mfa-error" : undefined}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? "one-time-code" : "off"}
                      pattern="[0-9]"
                      required
                      value={digit}
                      placeholder="•"
                      disabled={busy || sessionDead}
                      onFocus={(event) => event.target.select()}
                      onChange={(event) => {
                        if (!event.target.value) {
                          setDigits((previous) =>
                            previous.map((value, position) =>
                              position === index ? "" : value,
                            ),
                          );
                          setError("");
                          return;
                        }
                        fillDigits(event.target.value, index);
                      }}
                      onPaste={(event) => {
                        event.preventDefault();
                        fillDigits(event.clipboardData.getData("text"), index);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Backspace" && !digit && index > 0) {
                          event.preventDefault();
                          setDigits((previous) =>
                            previous.map((value, position) =>
                              position === index - 1 ? "" : value,
                            ),
                          );
                          inputs.current[index - 1]?.focus();
                        }
                        if (event.key === "ArrowLeft" && index > 0) {
                          event.preventDefault();
                          inputs.current[index - 1]?.focus();
                        }
                        if (event.key === "ArrowRight" && index < 5) {
                          event.preventDefault();
                          inputs.current[index + 1]?.focus();
                        }
                      }}
                      className="aspect-square w-full min-w-0 max-w-14 rounded-lg border border-border-strong bg-canvas text-center font-mono text-xl font-semibold text-text-primary placeholder:text-border-strong focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-center gap-3 text-sm text-text-muted">
                <div className="relative h-10 w-10 shrink-0">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 40 40"
                    className="h-full w-full -rotate-90"
                  >
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="text-border-subtle"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      pathLength="30"
                      strokeDasharray={`${seconds} 30`}
                      className="text-brand-primary"
                    />
                  </svg>
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center font-mono text-xs font-semibold text-brand-deep"
                  >
                    {seconds}
                  </span>
                </div>
                <p>
                  Mã làm mới sau{" "}
                  <strong className="font-mono font-semibold text-brand-deep">
                    {seconds}s
                  </strong>
                </p>
              </div>
            </>
          )}

          {error && (
            <div
              id="mfa-error"
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-critical-border bg-critical-bg p-4 text-sm leading-relaxed text-critical"
            >
              <AlertCircle
                aria-hidden="true"
                strokeWidth={1.75}
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <p>{error}</p>
            </div>
          )}

          {!isSetup && !sessionDead && (
            <div className="text-center">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRecovery((value) => !value);
                  setRecoveryCode("");
                  setDigits(Array(6).fill(""));
                  setError("");
                }}
                className="cursor-pointer text-sm font-medium text-brand-deep hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {recovery
                  ? "Quay lại mã xác thực 6 số"
                  : "Mất thiết bị? Dùng mã khôi phục dự phòng"}
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            disabled={busy}
            onClick={handleCancel}
            variant="ghost"
          >
            Quay lại đăng nhập
          </Button>
          <Button
            type="submit"
            disabled={
              busy ||
              sessionDead ||
              (isSetup
                ? setupLoading || !setupData || setupCode.length !== 6
                : recovery
                  ? recoveryCode.length !== 10
                  : digits.some((digit) => !digit))
            }
          >
            {busy
              ? "Đang xác thực…"
              : isSetup
                ? "Kích hoạt bảo vệ 2 lớp"
                : "Xác thực & Vào hệ thống"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
