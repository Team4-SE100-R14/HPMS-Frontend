import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLoginShell from "@/components/auth/AuthLoginShell";
import PatientPasswordReset from "@/components/auth/PatientPasswordReset";
import { HeartPulse, ShieldCheck, UserCheck } from "@/components/ui/Icon";
import { PATHS } from "@/router/paths";
import { DEMO_USERS } from "@/utils/demoUsers";

const PATIENT_DEMO_ACCOUNT = DEMO_USERS["bn-26-0001"];

export function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [usingDemo, setUsingDemo] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);

  const fillPatientDemo = () => {
    setUsername("bn-26-0001");
    setPassword(PATIENT_DEMO_ACCOUNT.password);
    setUsingDemo(true);
    setClearSignal((n) => n + 1);
  };

  return (
    <AuthLoginShell
      portal="patient"
      brandTitle="HPMS · Cổng Bệnh Nhân"
      brandSubtitle="Tra cứu hồ sơ sức khỏe, đơn thuốc và kết quả cận lâm sàng"
      brandIcon={
        <HeartPulse aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
      }
      brandIconClassName="bg-brand-deep text-surface"
      heading="Đăng nhập Cổng Bệnh nhân"
      subheading="Sử dụng Mã bệnh nhân, Số điện thoại hoặc Số CCCD đã đăng ký tại bệnh viện."
      usernameLabel="Mã bệnh nhân / SĐT / Số CCCD"
      usernamePlaceholder="VD: BN-26-0001, 0901234567 hoặc 079123456789"
      submitLabel="Đăng nhập Cổng Bệnh nhân"
      username={username}
      password={password}
      onAttemptClearError={clearSignal}
      onUsernameChange={(value) => {
        setUsername(value);
        setUsingDemo(false);
      }}
      onPasswordChange={(value) => {
        setPassword(value);
      }}
      isAccountAllowed={(entry) =>
        entry.user.role === "patient"
          ? null
          : "Tài khoản cán bộ y tế vui lòng đăng nhập qua Cổng Nội bộ Bệnh viện."
      }
      errorExtras={
        <Link
          to={PATHS.AUTH.INTERNAL_LOGIN}
          className="label-ui inline-block text-brand-deep underline hover:text-brand-dark"
        >
          Chuyển sang Cổng Đăng nhập Nội bộ →
        </Link>
      }
      quickFillSection={
        <div>
          <p id="patient-demo-label" className="label-ui text-text-muted">
            Truy cập nhanh tài khoản bệnh nhân mẫu
          </p>
          <button
            type="button"
            onClick={fillPatientDemo}
            aria-labelledby="patient-demo-label"
            aria-pressed={usingDemo}
            className={`interactive-tactile mt-2.5 flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left select-none ${
              usingDemo
                ? "border-brand-primary bg-brand-surface text-brand-deep shadow-clinical-xs"
                : "border-border-subtle bg-canvas text-text-primary hover:border-brand-primary hover:bg-brand-surface/50"
            }`}
          >
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-role-patient-bg text-role-patient">
                <UserCheck aria-hidden="true" className="h-5 w-5" />
              </span>
              <span>
                <span className="heading-card block text-text-primary">
                  {PATIENT_DEMO_ACCOUNT.user.name}
                </span>
                <span className="caption-meta block text-text-muted">
                  Mã BN:{" "}
                  <strong className="mono-data">
                    {PATIENT_DEMO_ACCOUNT.user.id}
                  </strong>{" "}
                  · SĐT <span className="mono-data">0901234567</span>
                </span>
              </span>
            </span>
            <span className="label-ui shrink-0 rounded-full border border-role-patient-border bg-role-patient-bg px-3 py-1 text-role-patient">
              {usingDemo ? "Đã điền" : "Điền nhanh"}
            </span>
          </button>
        </div>
      }
      selectedQuickFillLabel={
        usingDemo ? "Bệnh nhân (BN-26-0001 · Nguyễn Văn An)" : undefined
      }
      secondaryAction={
        <button
          type="button"
          onClick={() => setShowRecovery(true)}
          className="label-ui cursor-pointer text-brand-deep hover:underline"
        >
          Quên mật khẩu?
        </button>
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
        showRecovery ? (
          <PatientPasswordReset onClose={() => setShowRecovery(false)} />
        ) : undefined
      }
    />
  );
}

export default LoginPage;
