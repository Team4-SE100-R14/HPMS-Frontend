import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Button from "@/components/ui/Button";
import { ArrowLeft, Shield } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { TextInput } from "@/components/ui/TextInput";
import { SecurityHeader } from "@/components/security/SecurityHeader";
import { RecoveryCodesDialog } from "@/components/security/RecoveryCodesDialogs";
import { securityProfile } from "@/components/security/securityFixtures";
import { PATHS } from "@/router/paths";
import qrPreview from "@/assets/security/authenticator-preview.svg";
import {
  clearDemoSession,
  getLoginPathForRole,
  resolveSecurityContext,
} from "@/utils/session";

type SetupPreview = "default" | "error" | "loading";

export default function AuthenticatorSetupPage() {
  const [code, setCode] = useState("");
  const [showCodes, setShowCodes] = useState(false);
  const [preview, setPreview] = useState<SetupPreview>("default");
  const [copied, setCopied] = useState("");
  const navigate = useNavigate();
  const busy = preview === "loading";
  const activeContext = resolveSecurityContext(securityProfile);
  const activeProfile = {
    displayName: activeContext.displayName,
    username: activeContext.username,
    department: activeContext.department,
    initials: activeContext.initials,
  };
  const backLoginPath = getLoginPathForRole(activeContext.role);
  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText("HPMS-DEMO-NOT-A-REAL-KEY");
      setCopied("Đã sao chép khóa mẫu.");
    } catch {
      setCopied(
        "Không thể sao chép tự động. Vui lòng chọn và sao chép khóa mẫu.",
      );
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
      <SecurityHeader profile={activeProfile} />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          to={PATHS.ACCOUNT.SECURITY}
          className="mb-7 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-brand-deep focus-visible:outline-2 focus-visible:outline-brand-deep"
        >
          <ArrowLeft strokeWidth={1.8} className="h-4 w-4" />
          Bảo mật tài khoản
        </Link>
        <section
          className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-sm"
          aria-labelledby="setup-title"
        >
          <header className="border-b border-border-subtle bg-brand-surface/50 px-6 py-7 sm:px-8">
            <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-brand-deep/15 bg-surface text-brand-deep">
              <Shield strokeWidth={1.8} className="h-6 w-6" />
            </span>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-deep">
              Bảo vệ tài khoản của bạn
            </p>
            <h1
              id="setup-title"
              className="font-heading text-2xl font-bold tracking-tight"
            >
              Thiết lập ứng dụng xác thực 2 bước
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-text-muted">
              Đăng ký Authenticator để thêm một lớp bảo vệ khi đăng nhập vào
              HPMS.
            </p>
          </header>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (/^\d{6}$/.test(code) && !busy && preview !== "error")
                setShowCodes(true);
            }}
          >
            <ol className="space-y-7 p-6 sm:p-8">
              <li className="flex gap-4">
                <StepNumber value={1} />
                <div>
                  <h2 className="text-sm font-semibold">
                    Cài đặt ứng dụng Authenticator
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">
                    Sử dụng Google Authenticator hoặc Microsoft Authenticator
                    trên điện thoại của bạn.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <StepNumber value={2} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold">
                    Quét mã QR hoặc nhập khóa thủ công
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">
                    Thêm tài khoản mới trong ứng dụng xác thực.
                  </p>
                  <figure className="my-5">
                    <img
                      src={qrPreview}
                      alt="Hình minh họa mã QR thiết lập Authenticator, không dùng để đăng ký thực tế"
                      width={176}
                      height={176}
                      className="mx-auto rounded-xl border border-border-subtle bg-white p-3"
                    />
                    <figcaption className="mt-2 text-center text-xs text-text-muted">
                      Mã QR minh họa
                    </figcaption>
                  </figure>
                  <label
                    htmlFor="setup-demo-key"
                    className="mb-2 block text-xs font-semibold text-text-secondary"
                  >
                    Khóa nhập thủ công
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="setup-demo-key"
                      readOnly
                      value="HPMS-DEMO-NOT-A-REAL-KEY"
                      className="min-h-11 min-w-0 flex-1 rounded-lg border border-border-strong bg-canvas px-3 py-2 font-mono text-xs focus-visible:outline-2 focus-visible:outline-brand-deep"
                    />
                    <Button variant="secondary" onClick={copyKey}>
                      Sao chép khóa
                    </Button>
                  </div>
                  {copied && (
                    <p role="status" className="mt-2 text-xs text-info">
                      {copied}
                    </p>
                  )}
                </div>
              </li>
              <li className="flex gap-4">
                <StepNumber value={3} />
                <div className="min-w-0 flex-1">
                  <TextInput
                    label="Nhập mã 6 số để xác nhận"
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    pattern="[0-9]{6}"
                    required
                    disabled={busy}
                    placeholder="000000"
                    className="font-mono tracking-[0.35em]"
                    hint="Mã được hiển thị trong ứng dụng Authenticator."
                    error={
                      preview === "error"
                        ? "Mã xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại."
                        : undefined
                    }
                  />
                </div>
              </li>
            </ol>
            <div className="px-6 pb-6 sm:px-8">
              <Notice>
                Giao diện minh họa: QR và khóa mẫu không dùng để đăng ký thực
                tế. Nhập 6 chữ số bất kỳ để xem bước lưu mã khôi phục.
              </Notice>
            </div>
            <footer className="flex flex-col-reverse gap-3 border-t border-border-subtle bg-canvas px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
              <Button
                variant="secondary"
                onClick={() => {
                  clearDemoSession();
                  navigate(backLoginPath);
                }}
              >
                Quay lại đăng nhập
              </Button>
              <Button type="submit" disabled={code.length !== 6 || busy}>
                {busy ? "Đang xác nhận…" : "Xác nhận & Tiếp tục"}
              </Button>
            </footer>
          </form>
        </section>
        <label className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-text-muted">
          Xem trước trạng thái
          <select
            value={preview}
            onChange={(event) => setPreview(event.target.value as SetupPreview)}
            className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-secondary focus-visible:outline-2 focus-visible:outline-brand-deep"
          >
            <option value="default">Mặc định</option>
            <option value="error">Mã không hợp lệ</option>
            <option value="loading">Đang xác nhận</option>
          </select>
        </label>
      </main>
      {showCodes && (
        <RecoveryCodesDialog onDone={() => navigate(PATHS.ACCOUNT.SECURITY)} />
      )}
    </div>
  );
}

function StepNumber({ value }: { value: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-surface text-sm font-bold text-brand-deep"
    >
      {value}
    </span>
  );
}
