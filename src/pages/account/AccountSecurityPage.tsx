import { useState, type FormEvent } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { NewRecoveryCodesModal } from "@/components/auth/RecoveryCodesModals";
import { RecoveryConfirmDialog } from "@/components/security/RecoveryCodesDialogs";
import { SecurityHeader } from "@/components/security/SecurityHeader";
import Button from "@/components/ui/Button";
import {
  ArrowLeft,
  Check,
  Info,
  Key,
  Lock,
  Shield,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { getDetailedErrorMessage } from "@/services/apiError";
import { authService } from "@/services/authService";
import { clearSession } from "@/services/tokenStore";
import {
  PASSWORD_REQUIREMENTS_MESSAGE,
  validatePasswordChangeInput,
} from "@/utils/passwordPolicy";
import {
  getDashboardPathForRole,
  getLoginPathForRole,
  resolveSecurityContext,
  setPendingAuthRedirect,
} from "@/utils/session";

export default function AccountSecurityPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[] | null>(null);
  const [notice, setNotice] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [lastRegeneratedCount, setLastRegeneratedCount] = useState<
    number | null
  >(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user: sessionUser, claims, logout } = useAuth();

  const locationState = location.state as {
    from?: string;
    role?: string;
  } | null;

  const preferPatient =
    searchParams.get("role") === "patient" ||
    searchParams.get("from") === "patient" ||
    locationState?.from === PATHS.PATIENT.PORTAL ||
    locationState?.role === "patient";

  const activeContext = resolveSecurityContext(
    sessionUser,
    undefined,
    preferPatient,
  );
  const departmentLabel = activeContext.isPatient
    ? "Hồ sơ sức khỏe cá nhân"
    : Array.isArray(claims?.khoaPhongIds) && claims.khoaPhongIds.length > 0
      ? claims.khoaPhongIds.join(", ")
      : activeContext.department;

  const activeProfile = {
    displayName: activeContext.displayName,
    username: activeContext.username,
    department: departmentLabel,
    initials: activeContext.initials,
  };

  const loginPath = getLoginPathForRole(activeContext.role);
  const backTarget = activeContext.hasActiveSession
    ? getDashboardPathForRole(activeContext.role)
    : loginPath;
  const backLabel = activeContext.isPatient
    ? "Quay lại Cổng bệnh nhân"
    : activeContext.role === "paraclinical_tech"
      ? "Quay lại Hàng đợi CLS"
      : activeContext.hasActiveSession
        ? "Quay lại Không gian làm việc"
        : "Quay lại đăng nhập";

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (changingPassword) return;
    setPasswordError("");

    const validationError = validatePasswordChangeInput(
      currentPassword,
      newPassword,
      confirmPassword,
    );
    if (validationError) {
      setPasswordError(validationError);
      return;
    }

    setChangingPassword(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      const passwordChangedNotice =
        "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.";
      setPendingAuthRedirect({
        to: loginPath,
        passwordChangedNotice,
      });
      clearSession({ broadcast: true });
      navigate(loginPath, {
        replace: true,
        state: { passwordChangedNotice },
      });
    } catch (err) {
      setPasswordError(getDetailedErrorMessage(err));
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
      <SecurityHeader profile={activeProfile} />
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-10">
        <nav
          aria-label="Đường dẫn"
          className="caption-meta mb-8 flex items-center gap-2 text-text-muted"
        >
          {activeContext.isPatient && (
            <>
              <Link
                to={PATHS.PATIENT.PORTAL}
                className="rounded hover:text-brand-deep"
              >
                Cổng bệnh nhân
              </Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span aria-current="page" className="font-medium text-text-secondary">
            Bảo mật tài khoản
          </span>
        </nav>
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="display-kpi text-text-primary">Bảo mật tài khoản</h1>
          </div>
          <Link
            to={backTarget}
            className="label-ui inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-brand-deep transition-colors hover:bg-brand-surface"
          >
            <ArrowLeft strokeWidth={1.8} className="h-4 w-4" />
            {backLabel}
          </Link>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-6">
            <section
              aria-label="Thông tin tài khoản"
              className="flex flex-wrap items-center gap-4 rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs sm:p-6"
            >
              <span
                aria-hidden="true"
                className="heading-section flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-surface font-bold text-brand-deep"
              >
                {activeProfile.initials}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="heading-section text-text-primary">
                  {activeProfile.displayName}
                </h2>
                <p className="body-clinical mt-1 break-words text-text-muted">
                  {activeProfile.username && (
                    <>
                      <span className="mono-data">
                        {activeProfile.username}
                      </span>{" "}
                      ·{" "}
                    </>
                  )}
                  {activeProfile.department}
                </p>
              </div>
              <span
                className={`label-ui rounded-full border px-3 py-1 ${activeContext.roleBadgeClass}`}
              >
                {activeContext.roleLabel}
              </span>
            </section>

            <section
              aria-labelledby="mfa-heading"
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5 sm:px-6">
                <h2
                  id="mfa-heading"
                  className="heading-section flex items-center gap-3"
                >
                  <Shield
                    strokeWidth={1.8}
                    className="h-5 w-5 text-brand-deep"
                  />
                  Xác thực 2 bước (MFA)
                </h2>
                <span className="label-ui inline-flex items-center gap-1.5 rounded-full border border-normal/20 bg-normal-bg px-3 py-1.5 text-normal-deep">
                  <Check strokeWidth={1.8} className="h-3.5 w-3.5" />
                  Đang hoạt động
                </span>
              </div>
              <div className="space-y-6 p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-canvas text-brand-deep">
                    <Key strokeWidth={1.8} className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="heading-card text-text-primary">
                      Mã khôi phục
                    </h3>
                    <p className="body-clinical mt-2 text-text-muted">
                      Dùng mã khôi phục khi bạn mất thiết bị hoặc không thể truy
                      cập ứng dụng xác thực. Mỗi mã chỉ được sử dụng một lần.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-border-subtle bg-canvas p-5">
                  <div className="min-w-0 flex-1">
                    {lastRegeneratedCount !== null ? (
                      <>
                        <p className="body-clinical font-semibold text-text-primary">
                          Đã tạo {lastRegeneratedCount} mã khôi phục mới trong
                          phiên này
                        </p>
                        <p className="caption-meta mt-1.5 text-text-muted">
                          Bộ mã mới đã được xác nhận sao lưu; các mã cũ đã hết
                          hiệu lực.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="body-clinical font-semibold text-text-primary">
                          Mã khôi phục chỉ hiển thị một lần
                        </p>
                        <p className="caption-meta mt-1.5 text-text-muted">
                          Hệ thống chỉ hiển thị mã một lần khi thiết lập MFA
                          hoặc khi bạn tạo lại bộ mã mới.
                        </p>
                      </>
                    )}
                  </div>
                  <Button
                    disabled={!activeContext.hasActiveSession}
                    onClick={() => {
                      setNotice("");
                      setRecoveryError("");
                      setConfirmOpen(true);
                    }}
                  >
                    Tạo lại mã khôi phục
                  </Button>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-text-secondary">
                  <Info
                    strokeWidth={1.8}
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep"
                  />
                  <p className="body-clinical">
                    Cần chuyển ứng dụng Authenticator sang thiết bị mới hoặc mất
                    quyền truy cập MFA? Liên hệ Quản trị viên bệnh viện để xác
                    minh danh tính và đặt lại MFA.
                  </p>
                </div>
                <div className="caption-meta flex items-start gap-2 text-text-muted">
                  <Info strokeWidth={1.8} className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Tạo bộ mã mới sẽ vô hiệu hóa toàn bộ mã cũ, kể cả những mã
                    chưa được sử dụng.
                  </p>
                </div>
              </div>
            </section>

            {notice && <Notice tone="success">{notice}</Notice>}
            {recoveryError && <Notice tone="error">{recoveryError}</Notice>}

            <section
              aria-labelledby="change-password-heading"
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5 sm:px-6">
                <h2
                  id="change-password-heading"
                  className="heading-section flex items-center gap-3"
                >
                  <Lock
                    strokeWidth={1.8}
                    className="h-5 w-5 text-brand-deep"
                  />
                  Đổi mật khẩu
                </h2>
              </div>
              <form
                onSubmit={handlePasswordSubmit}
                noValidate
                className="space-y-4 p-5 sm:p-6"
              >
                <PasswordInput
                  id="account-current-password"
                  label="Mật khẩu hiện tại"
                  autoComplete="current-password"
                  disabled={changingPassword || !activeContext.hasActiveSession}
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    setPasswordError("");
                  }}
                  required
                />
                <PasswordInput
                  id="account-new-password"
                  label="Mật khẩu mới"
                  autoComplete="new-password"
                  hint={PASSWORD_REQUIREMENTS_MESSAGE}
                  disabled={changingPassword || !activeContext.hasActiveSession}
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    setPasswordError("");
                  }}
                  required
                />
                <PasswordInput
                  id="account-confirm-password"
                  label="Xác nhận mật khẩu mới"
                  autoComplete="new-password"
                  disabled={changingPassword || !activeContext.hasActiveSession}
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setPasswordError("");
                  }}
                  required
                />

                <Notice tone="info">
                  Sau khi đổi mật khẩu, tất cả phiên đăng nhập hiện tại sẽ kết
                  thúc và bạn cần đăng nhập lại bằng mật khẩu mới.
                </Notice>

                {passwordError && (
                  <Notice tone="error">{passwordError}</Notice>
                )}

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    disabled={
                      changingPassword ||
                      !activeContext.hasActiveSession ||
                      !currentPassword ||
                      !newPassword ||
                      !confirmPassword
                    }
                  >
                    {changingPassword ? "Đang cập nhật…" : "Đổi mật khẩu"}
                  </Button>
                </div>
              </form>
            </section>

            <section className="rounded-xl border border-border-subtle bg-surface p-6 shadow-clinical-xs">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="heading-section text-text-primary">
                    Phiên đăng nhập trên mọi thiết bị
                  </h2>
                  <p className="body-clinical mt-1 text-text-secondary">
                    Thu hồi toàn bộ phiên đang mở trên các máy tính và trình
                    duyệt khác của tài khoản này.
                  </p>
                </div>
                <Button
                  variant="danger"
                  disabled={loggingOutAll || !activeContext.hasActiveSession}
                  onClick={async () => {
                    if (loggingOutAll) return;
                    setLoggingOutAll(true);
                    try {
                      await logout({ allDevices: true });
                    } catch {
                      // Local session is already cleared by confirmServerLogout.
                    } finally {
                      setLoggingOutAll(false);
                      navigate(loginPath, { replace: true });
                    }
                  }}
                >
                  {loggingOutAll
                    ? "Đang đăng xuất…"
                    : "Đăng xuất tất cả thiết bị"}
                </Button>
              </div>
            </section>
          </div>

          <aside aria-label="Hướng dẫn bảo mật" className="space-y-5">
            <section className="rounded-xl border border-brand-deep/15 bg-brand-surface p-6">
              <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface text-brand-deep">
                <Shield strokeWidth={1.8} className="h-5 w-5" />
              </span>
              <h2 className="heading-section text-brand-dark">
                Lưu ý bảo mật
              </h2>
              <ul className="body-clinical mt-5 space-y-4 text-text-secondary">
                {[
                  "Không chia sẻ mã xác thực với người khác.",
                  "Lưu mã khôi phục tách biệt với thiết bị xác thực.",
                  "Đăng xuất hoặc khóa màn hình khi rời vị trí làm việc.",
                ].map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <Check
                      strokeWidth={1.8}
                      className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep"
                    />
                    {text}
                  </li>
                ))}
              </ul>
            </section>
            <p className="caption-meta px-1 text-text-muted">
              Mất thiết bị và không còn mã khôi phục? Liên hệ quản trị viên để
              được hỗ trợ xác minh danh tính và đặt lại MFA.
            </p>
          </aside>
        </div>
      </main>

      {confirmOpen && (
        <RecoveryConfirmDialog
          onClose={() => setConfirmOpen(false)}
          onRegenerated={(codes) => {
            setConfirmOpen(false);
            if (codes.length === 0) {
              setRecoveryError(
                "Máy chủ không trả về mã khôi phục mới. Vui lòng thử lại hoặc liên hệ Quản trị viên.",
              );
              return;
            }
            setGeneratedCodes(codes);
          }}
        />
      )}

      {generatedCodes && generatedCodes.length > 0 && (
        <NewRecoveryCodesModal
          codes={generatedCodes}
          username={activeProfile.username || activeProfile.displayName}
          onDone={() => {
            const count = generatedCodes.length;
            setGeneratedCodes(null);
            setLastRegeneratedCount(count);
            setNotice(
              `Đã tạo lại ${count} mã khôi phục mới và xác nhận sao lưu. Các mã cũ không còn hiệu lực.`,
            );
          }}
        />
      )}
    </div>
  );
}
