import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { RoleCredentialPicker } from "@/components/auth/RoleCredentialPicker";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CheckboxInput } from "@/components/ui/CheckboxInput";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import type { ManagedAccount } from "@/types/account";
import {
  DEMO_ACCOUNTS,
  DEMO_LOGIN_PASSWORD,
  DEMO_ROLE_SHORTCUTS,
  findDemoAccount,
} from "@/utils/staffDirectory";

export function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [remember, setRemember] = useState(false);

  const account = findDemoAccount(username);
  const lockedUntilLabel =
    account?.status === "locked" ? account.lockedUntilLabel : undefined;

  const selectAccount = (demoAccount: ManagedAccount) => {
    setUsername(demoAccount.username);
    setPassword(DEMO_LOGIN_PASSWORD);
    setSelectedId(demoAccount.id);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const role = (account?.role || "").toLowerCase();
    if (role === "patient" || username.trim().toLowerCase().startsWith("bn-")) {
      navigate(PATHS.PATIENT.PORTAL);
      return;
    }
    if (
      role === "paraclinical_tech" ||
      role === "kythuatviencls" ||
      role === "paraclinical_technician" ||
      username.trim().toLowerCase() === "tuan.cls"
    ) {
      navigate(PATHS.CLINICAL.PARACLINICAL);
      return;
    }
    // UI milestone only: navigate on the mock directory so every screen is reviewable.
    // Replace with the auth service call once the backend is integrated.
    navigate(
      account?.totpStatus === "not_enrolled"
        ? PATHS.AUTH.MFA_SETUP
        : PATHS.AUTH.MFA_VERIFY,
    );
  };

  return (
    <AuthLayout
      title="Đăng nhập Hệ thống HPMS"
      description="Nhập thông tin tài khoản để truy cập không gian làm việc của bạn."
    >
      <div className="mb-6 border-b border-border-subtle pb-6">
        <RoleCredentialPicker
          accounts={DEMO_ROLE_SHORTCUTS}
          selectedId={selectedId}
          onSelect={selectAccount}
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <TextInput
          label="Tên đăng nhập / Mã định danh"
          value={username}
          onChange={(event) => {
            setUsername(event.target.value);
            setSelectedId(undefined);
          }}
          placeholder="Nhập username, mã NV-26-xxxx hoặc BN-26-xxxx"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={lockedUntilLabel ? true : undefined}
          aria-describedby={lockedUntilLabel ? "login-lockout" : undefined}
        />

        <PasswordInput
          label="Mật khẩu"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Tối thiểu 8 ký tự"
          autoComplete="current-password"
          required
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <CheckboxInput
            label="Ghi nhớ phiên đăng nhập"
            checked={remember}
            onChange={setRemember}
          />
          <Link
            to={PATHS.AUTH.FORGOT_PASSWORD}
            className="body-clinical text-brand-deep hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>

        {lockedUntilLabel && (
          <Alert
            id="login-lockout"
            tone="danger"
            title="Tài khoản đang bị tạm khóa"
          >
            <p>
              Tài khoản bị khóa 15 phút sau 5 lần nhập sai liên tiếp, kèm
              backoff tăng dần ở các vòng sau. Thời gian còn lại:{" "}
              <strong className="mono-data">{lockedUntilLabel}</strong>.
            </p>
            <p className="mt-1">
              Liên hệ Quản trị viên để mở khóa sớm qua{" "}
              <Link
                to={PATHS.AUTH.FORGOT_PASSWORD}
                className="font-semibold underline"
              >
                yêu cầu hỗ trợ tài khoản
              </Link>
              .
            </p>
          </Alert>
        )}

        <Button
          type="submit"
          fullWidth
          icon="arrowRight"
          iconPosition="end"
          disabled={!username || !password || !!lockedUntilLabel}
        >
          Đăng nhập vào hệ thống
        </Button>
      </form>

      <div className="mt-6 space-y-3 border-t border-border-subtle pt-5">
        <Alert tone="info">
          Màn hình chưa gọi API. Đăng nhập thử bằng một vai trò mẫu ở trên (mật
          khẩu <span className="font-mono">{DEMO_LOGIN_PASSWORD}</span>), hoặc
          xem trước{" "}
          <Link to={PATHS.AUTH.MFA_SETUP} className="font-semibold underline">
            bước thiết lập TOTP lần đầu
          </Link>
          .
        </Alert>
        <Link
          to={PATHS.ADMIN.ACCOUNTS}
          className="inline-flex items-center gap-2 body-clinical text-brand-deep hover:underline"
        >
          <Icon name="users" className="h-4 w-4" />
          Quản lý tài khoản &amp; phân quyền ({DEMO_ACCOUNTS.length} bản ghi
          mẫu)
        </Link>
      </div>
    </AuthLayout>
  );
}

export default LoginPage;
