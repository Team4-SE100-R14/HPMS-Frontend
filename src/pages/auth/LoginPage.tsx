import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AuthLoginShell from "@/components/auth/AuthLoginShell";
import PatientPasswordReset from "@/components/auth/PatientPasswordReset";
import { PatientRegistrationModal } from "@/components/auth/PatientRegistrationModal";
import Favicon from "@/components/ui/Favicon";
import { ShieldCheck } from "@/components/ui/Icon";
import { PATHS } from "@/router/paths";

export function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showRecovery, setShowRecovery] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);

  useEffect(() => {
    if (registered) {
      document.getElementById("login-password")?.focus();
    }
  }, [registered]);

  const handleRegistered = (patientCode: string) => {
    setUsername(patientCode);
    setPassword("");
    setRegistered(true);
    setClearSignal((n) => n + 1);
    setShowRegistration(false);
  };

  return (
    <AuthLoginShell
      portal="patient"
      brandTitle="HPMS · Cổng Bệnh Nhân"
      brandSubtitle="Tra cứu hồ sơ sức khỏe, đơn thuốc và kết quả cận lâm sàng"
      brandIcon={<Favicon size={44} className="shadow-clinical-xs" />}
      brandIconClassName=""
      heading="Đăng nhập Cổng Bệnh nhân"
      subheading="Sử dụng Tên đăng nhập hoặc Mã bệnh nhân đã đăng ký tại bệnh viện."
      usernameLabel="Tên đăng nhập / Mã bệnh nhân"
      usernamePlaceholder="VD: BN-26-0001"
      submitLabel="Đăng nhập Cổng Bệnh nhân"
      username={username}
      password={password}
      onAttemptClearError={clearSignal}
      onUsernameChange={(value) => {
        setUsername(value);
        setRegistered(false);
      }}
      onPasswordChange={setPassword}
      secondaryAction={
        <div className="w-full space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => {
                setRegistered(false);
                setShowRegistration(true);
              }}
              className="label-ui min-h-11 cursor-pointer text-brand-deep hover:underline"
            >
              Đăng ký tài khoản
            </button>
            <button
              type="button"
              onClick={() => setShowRecovery(true)}
              className="label-ui min-h-11 cursor-pointer text-brand-deep hover:underline"
            >
              Quên mật khẩu?
            </button>
          </div>
          {registered && (
            <p role="status" className="text-sm text-normal">
              Đã tạo tài khoản. Nhập mật khẩu vừa đặt để đăng nhập.
            </p>
          )}
        </div>
      }
      footerLink={
        <div className="pt-1">
          <Link
            to={PATHS.AUTH.INTERNAL_LOGIN}
            className="caption-meta inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 font-medium text-text-secondary shadow-clinical-xs transition-colors hover:border-brand-primary hover:text-brand-deep"
          >
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
            Dành cho nhân viên y tế: Cổng đăng nhập nội bộ →
          </Link>
        </div>
      }
      extraModals={
        showRegistration ? (
          <PatientRegistrationModal
            onClose={() => setShowRegistration(false)}
            onRegistered={handleRegistered}
          />
        ) : showRecovery ? (
          <PatientPasswordReset onClose={() => setShowRecovery(false)} />
        ) : undefined
      }
    />
  );
}

export default LoginPage;
