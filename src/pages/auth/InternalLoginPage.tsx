import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLoginShell from "@/components/auth/AuthLoginShell";
import { ShieldCheck } from "@/components/ui/Icon";
import { PATHS } from "@/router/paths";

export function InternalLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  return (
    <AuthLoginShell
      portal="internal"
      brandBadge={
        <span className="label-ui inline-flex items-center gap-1.5 rounded-full border border-role-admin-border bg-role-admin-bg px-3 py-1 text-role-admin">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
          Cổng Nội Bộ Bệnh Viện · Bảo mật MFA
        </span>
      }
      brandTitle="HPMS · Nội Bộ Bệnh Viện"
      brandSubtitle="Cổng đăng nhập dành riêng cho Bác sĩ, Điều dưỡng, KTV CLS, Tiếp đón và Quản trị"
      brandIcon={
        <ShieldCheck
          aria-hidden="true"
          strokeWidth={1.75}
          className="h-6 w-6"
        />
      }
      brandIconClassName="bg-brand-dark text-surface"
      heading="Đăng nhập Hệ thống Nội bộ"
      subheading="Nhập tên đăng nhập hoặc mã nhân viên được Quản trị viên cấp."
      usernameLabel="Tên đăng nhập / Mã nhân viên"
      usernamePlaceholder="VD: dat.nguyen, tuan.cls, AD001 hoặc NV-26-004"
      submitLabel="Đăng nhập Cổng Nội bộ"
      username={username}
      password={password}
      onUsernameChange={setUsername}
      onPasswordChange={setPassword}
      secondaryAction={
        <p className="caption-meta text-text-muted">
          Quên mật khẩu nhân viên? Liên hệ Quản trị viên để xác minh danh tính.
        </p>
      }
      footerLink={
        <div className="pt-1">
          <Link
            to={PATHS.AUTH.LOGIN}
            className="caption-meta inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 font-medium text-text-secondary shadow-clinical-xs transition-colors hover:border-brand-primary hover:text-brand-deep"
          >
            ← Quay lại Cổng đăng nhập Bệnh nhân
          </Link>
        </div>
      }
    />
  );
}

export default InternalLoginPage;
