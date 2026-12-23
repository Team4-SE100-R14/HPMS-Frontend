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
      brandTitle="HPMS Nội bộ"
      brandSubtitle="Dành cho nhân viên y tế và quản trị"
      brandIcon={
        <ShieldCheck
          aria-hidden="true"
          strokeWidth={1.75}
          className="h-6 w-6"
        />
      }
      brandIconClassName="bg-brand-dark text-surface"
      heading="Đăng nhập"
      subheading="Nhập tên đăng nhập hoặc mã nhân viên."
      usernameLabel="Tên đăng nhập / Mã nhân viên"
      usernamePlaceholder="VD: dat.nguyen, tuan.cls, AD001 hoặc NV-26-004"
      submitLabel="Đăng nhập"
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
            Đăng nhập bệnh nhân
          </Link>
        </div>
      }
    />
  );
}

export default InternalLoginPage;
