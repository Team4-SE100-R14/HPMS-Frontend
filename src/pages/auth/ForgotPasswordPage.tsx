import { useNavigate } from "react-router-dom";
import PatientPasswordReset from "@/components/auth/PatientPasswordReset";
import { PATHS } from "@/router/paths";

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-4 py-10">
      <p className="caption-meta text-text-muted">
        Quên mật khẩu nhân viên? Liên hệ Quản trị viên để xác minh danh tính.
      </p>
      <PatientPasswordReset
        onClose={() => navigate(PATHS.AUTH.LOGIN, { replace: true })}
      />
    </main>
  );
}

export default ForgotPasswordPage;
