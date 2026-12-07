import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLoginShell from "@/components/auth/AuthLoginShell";
import PatientPasswordReset from "@/components/auth/PatientPasswordReset";
import Favicon from "@/components/ui/Favicon";
import { ShieldCheck } from "@/components/ui/Icon";
import { PATHS } from "@/router/paths";

export function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showRecovery, setShowRecovery] = useState(false);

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
      onUsernameChange={setUsername}
      onPasswordChange={setPassword}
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
