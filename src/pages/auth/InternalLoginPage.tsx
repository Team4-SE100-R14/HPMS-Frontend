import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLoginShell from "@/components/auth/AuthLoginShell";
import { ShieldCheck } from "@/components/ui/Icon";
import { PATHS } from "@/router/paths";
import { DEMO_USERS, STAFF_ROLE_OPTIONS } from "@/utils/demoUsers";

export function InternalLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRoleKey, setSelectedRoleKey] = useState<string | null>(null);
  const [clearSignal, setClearSignal] = useState(0);

  const selectRole = (key: string) => {
    setUsername(key);
    setPassword(DEMO_USERS[key].password);
    setSelectedRoleKey(key);
    setClearSignal((n) => n + 1);
  };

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
      subheading="Chọn nhanh vai trò nhân sự minh họa hoặc nhập tài khoản nội bộ được cấp."
      usernameLabel="Tên đăng nhập / Mã nhân viên"
      usernamePlaceholder="VD: dat.nguyen, tuan.cls, AD001 hoặc NV-26-004"
      submitLabel="Đăng nhập Cổng Nội bộ"
      username={username}
      password={password}
      onAttemptClearError={clearSignal}
      onUsernameChange={(value) => {
        setUsername(value);
        setSelectedRoleKey(null);
      }}
      onPasswordChange={(value) => {
        setPassword(value);
      }}
      isAccountAllowed={(entry) =>
        entry.user.role === "patient"
          ? "Tài khoản bệnh nhân vui lòng đăng nhập tại Cổng Bệnh nhân."
          : null
      }
      errorExtras={
        <Link
          to={PATHS.AUTH.LOGIN}
          className="label-ui inline-block text-brand-deep underline hover:text-brand-dark"
        >
          Về Cổng Đăng nhập Bệnh nhân →
        </Link>
      }
      quickFillSection={
        <div>
          <p
            id="internal-role-picker-label"
            className="label-ui text-text-muted uppercase"
          >
            Chọn nhanh vai trò nhân viên demo
          </p>
          <div
            role="group"
            aria-labelledby="internal-role-picker-label"
            className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
          >
            {STAFF_ROLE_OPTIONS.map((item) => {
              const isCurrent = selectedRoleKey === item.username;
              return (
                <button
                  key={item.username}
                  type="button"
                  onClick={() => selectRole(item.username)}
                  aria-pressed={isCurrent}
                  className={`interactive-tactile label-ui cursor-pointer rounded-lg border px-3 py-2.5 text-left select-none ${
                    isCurrent
                      ? "border-brand-primary bg-brand-surface text-brand-deep shadow-clinical-xs"
                      : "border-border-subtle bg-surface text-text-secondary hover:border-brand-deep hover:bg-subsurface"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      }
      selectedQuickFillLabel={
        selectedRoleKey
          ? `vai trò ${
              STAFF_ROLE_OPTIONS.find((r) => r.username === selectedRoleKey)
                ?.label || ""
            }`
          : undefined
      }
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
