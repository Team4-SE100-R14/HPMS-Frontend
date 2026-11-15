import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import Button from "@/components/ui/Button";
import {
  ArrowLeft,
  Check,
  Clock,
  Info,
  Key,
  Lock,
  Shield,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { SecurityHeader } from "@/components/security/SecurityHeader";
import { WorkstationLockDialog } from "@/components/security/WorkstationLockDialog";
import { SessionExpiryDialog } from "@/components/security/SessionExpiryDialog";
import {
  RecoveryCodesDialog,
  RecoveryConfirmDialog,
} from "@/components/security/RecoveryCodesDialogs";
import { securityProfile } from "@/components/security/securityFixtures";
import { PATHS } from "@/router/paths";
import type { SecurityDialog, SecurityPreviewState } from "@/types/security";
import {
  clearDemoSession,
  getLoginPathForRole,
  resolveSecurityContext,
  SESSION_STORAGE_KEY,
} from "@/utils/session";

export default function AccountSecurityPage() {
  const [dialog, setDialog] = useState<SecurityDialog>(null);
  const [preview, setPreview] = useState<SecurityPreviewState>("default");
  const [notice, setNotice] = useState("");
  const [codesReplaced, setCodesReplaced] = useState(false);
  const [, setSessionEpoch] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_STORAGE_KEY || event.key === null) {
        setSessionEpoch((n) => n + 1);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const locationState = location.state as {
    from?: string;
    role?: string;
  } | null;

  const preferPatient =
    searchParams.get("role") === "patient" ||
    searchParams.get("from") === "patient" ||
    locationState?.from === PATHS.PATIENT.PORTAL ||
    locationState?.role === "patient";

  const activeContext = resolveSecurityContext(securityProfile, preferPatient);
  const activeProfile = {
    displayName: activeContext.displayName,
    username: activeContext.username,
    department: activeContext.department,
    initials: activeContext.initials,
  };

  const loginPath = getLoginPathForRole(activeContext.role);
  const backTarget = activeContext.isPatient
    ? PATHS.PATIENT.PORTAL
    : activeContext.role === "paraclinical_tech"
      ? PATHS.CLINICAL.PARACLINICAL
      : activeContext.role === "admin"
        ? PATHS.ADMIN.ACCOUNTS
        : loginPath;
  const backLabel = activeContext.isPatient
    ? "Quay lại Cổng bệnh nhân"
    : activeContext.role === "paraclinical_tech"
      ? "Quay lại Hàng đợi CLS"
      : activeContext.role === "admin"
        ? "Quản trị tài khoản nhân viên"
        : "Quay lại đăng nhập";

  const handleLogout = () => {
    clearDemoSession();
    navigate(loginPath);
  };

  const openDialog = (next: SecurityDialog) => {
    setNotice("");
    setDialog(next);
  };
  const finishPreview = (message: string) => {
    setDialog(null);
    setNotice(message);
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
            <p className="label-ui mb-2 uppercase tracking-[0.16em] text-brand-deep">
              Tài khoản của tôi
            </p>
            <h1 className="display-kpi text-text-primary">Bảo mật tài khoản</h1>
            <p className="body-clinical mt-3 max-w-xl text-text-muted">
              Quản lý xác thực đa yếu tố và mã khôi phục để bảo vệ quyền truy
              cập tài khoản của bạn.
            </p>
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
                  <span className="mono-data">{activeProfile.username}</span> ·{" "}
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
                  Xác thực đa yếu tố (MFA)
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
                      Mã khôi phục dự phòng
                    </h3>
                    <p className="body-clinical mt-2 text-text-muted">
                      Dùng mã khôi phục khi bạn mất thiết bị hoặc không thể truy
                      cập ứng dụng xác thực. Mỗi mã chỉ được sử dụng một lần.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-border-subtle bg-canvas p-5">
                  <div>
                    <p className="flex items-baseline gap-2">
                      <strong className="font-mono text-3xl font-semibold text-brand-dark">
                        {codesReplaced ? 8 : 6}
                        <span className="text-lg font-normal text-text-muted">
                          /8
                        </span>
                      </strong>
                      <span className="body-clinical text-text-secondary">
                        mã còn khả dụng
                      </span>
                    </p>
                    <p className="caption-meta mt-2 text-text-muted">
                      {codesReplaced
                        ? "Bộ mã mới đã được xác nhận sao lưu."
                        : "Bạn nên lưu bộ mã ở nơi an toàn."}
                    </p>
                  </div>
                  <Button onClick={() => openDialog("recovery-confirm")}>
                    Tạo lại mã khôi phục
                  </Button>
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
          </div>

          <aside aria-label="Hướng dẫn bảo mật" className="space-y-5">
            <section className="rounded-xl border border-brand-deep/15 bg-brand-surface p-6">
              <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface text-brand-deep">
                <Shield strokeWidth={1.8} className="h-5 w-5" />
              </span>
              <h2 className="heading-section text-brand-dark">
                Thêm một lớp bảo vệ
              </h2>
              <p className="body-clinical mt-3 text-text-secondary">
                MFA giúp bảo vệ tài khoản ngay cả khi mật khẩu của bạn bị lộ.
              </p>
              <ul className="body-clinical mt-5 space-y-4 text-text-secondary">
                {[
                  "Không chia sẻ mã xác thực với người khác.",
                  "Lưu mã khôi phục tách biệt với thiết bị xác thực.",
                  "Khóa máy trạm khi rời vị trí làm việc.",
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

        <section
          aria-labelledby="preview-heading"
          className="mt-9 rounded-xl border border-dashed border-border-strong bg-surface p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2
                id="preview-heading"
                className="heading-card text-text-secondary"
              >
                Xem trước giao diện bảo mật
              </h2>
              <p className="caption-meta mt-1 max-w-2xl text-text-muted">
                Dữ liệu minh họa. Các thao tác chỉ chuyển giao diện, không xác
                thực tài khoản hoặc thay đổi phiên làm việc thực tế.
              </p>
            </div>
            <label className="caption-meta flex items-center gap-2 font-medium text-text-secondary">
              Kịch bản
              <select
                value={preview}
                onChange={(event) =>
                  setPreview(event.target.value as SecurityPreviewState)
                }
                className="body-clinical min-h-11 rounded-lg border border-border-strong bg-surface px-3"
              >
                <option value="default">Mặc định</option>
                <option value="error">Lỗi</option>
                <option value="loading">Đang xử lý</option>
                <option value="expired">Đã hết hạn (phiên)</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => openDialog("lock")}>
              <Lock strokeWidth={1.8} className="h-4 w-4" />
              Khóa máy trạm
            </Button>
            <Button variant="secondary" onClick={() => openDialog("expiry")}>
              <Clock strokeWidth={1.8} className="h-4 w-4" />
              Hết hạn phiên
            </Button>
            <Link
              to={PATHS.AUTH.AUTHENTICATOR_SETUP}
              className="label-ui inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-text-secondary transition-colors hover:border-brand-primary hover:bg-canvas hover:text-brand-deep"
            >
              <Shield strokeWidth={1.8} className="h-4 w-4" />
              Đăng ký Authenticator
            </Link>
          </div>
        </section>
        <p className="caption-meta mt-8 text-center text-text-muted">
          HPMS · Bảo vệ tài khoản và thông tin sức khỏe của bạn
        </p>
      </main>

      {dialog === "lock" && (
        <WorkstationLockDialog
          profile={activeProfile}
          preview={preview}
          onUnlock={() =>
            finishPreview("Đã xem trước giao diện mở khóa máy trạm.")
          }
          onLogout={handleLogout}
        />
      )}
      {dialog === "expiry" && (
        <SessionExpiryDialog
          preview={preview}
          onRenew={() =>
            finishPreview("Đã xem trước giao diện gia hạn phiên làm việc.")
          }
          onLogout={handleLogout}
        />
      )}
      {dialog === "recovery-confirm" && (
        <RecoveryConfirmDialog
          preview={preview}
          onClose={() => setDialog(null)}
          onContinue={() => setDialog("recovery-codes")}
        />
      )}
      {dialog === "recovery-codes" && (
        <RecoveryCodesDialog
          onDone={() => {
            setCodesReplaced(true);
            finishPreview(
              "Đã hoàn tất xem trước bộ mã khôi phục mới và xác nhận sao lưu.",
            );
          }}
        />
      )}
    </div>
  );
}
