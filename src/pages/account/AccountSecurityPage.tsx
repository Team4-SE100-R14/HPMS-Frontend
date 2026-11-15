import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Button from "@/components/ui/Button";
import {
  ArrowLeft,
  Check,
  Info,
  Key,
  Shield,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import {
  getDashboardPath,
  SecurityHeader,
} from "@/components/security/SecurityHeader";
import { WorkstationLockDialog } from "@/components/security/WorkstationLockDialog";
import { SessionExpiryDialog } from "@/components/security/SessionExpiryDialog";
import {
  RecoveryCodesDialog,
  RecoveryConfirmDialog,
} from "@/components/security/RecoveryCodesDialogs";
import { securityProfile } from "@/components/security/securityFixtures";
import { PATHS } from "@/router/paths";
import type { SecurityDialog, SecurityPreviewState } from "@/types/security";
import { readAuthSession } from "@/utils/authSession";

export default function AccountSecurityPage() {
  const [dialog, setDialog] = useState<SecurityDialog>(null);
  const preview: SecurityPreviewState = "default";
  const [notice, setNotice] = useState("");
  const [codesReplaced, setCodesReplaced] = useState(false);
  const navigate = useNavigate();
  const currentUser = readAuthSession();
  const profile = currentUser
    ? {
        displayName: currentUser.name,
        username: currentUser.id,
        department: currentUser.department || "Tài khoản bệnh nhân",
        initials: currentUser.name
          .split(/\s+/)
          .map((part) => part[0])
          .join("")
          .slice(-2)
          .toUpperCase(),
      }
    : securityProfile;
  const canRegenerateRecoveryCodes =
    currentUser !== null && currentUser.role !== "physician";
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
      <SecurityHeader profile={profile} />
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-10">
        <nav
          aria-label="Đường dẫn"
          className="mb-8 flex items-center gap-2 text-xs text-text-muted"
        >
          <span aria-current="page" className="font-medium text-text-secondary">
            Bảo mật tài khoản
          </span>
        </nav>
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-deep">
              Tài khoản của tôi
            </p>
            <h1 className="font-heading text-3xl font-bold tracking-tight text-text-primary">
              Bảo mật tài khoản
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-muted">
              Quản lý xác thực đa yếu tố và mã khôi phục để bảo vệ quyền truy
              cập tài khoản của bạn.
            </p>
          </div>
          <Link
            to={getDashboardPath(currentUser?.role)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand-deep hover:bg-brand-surface focus-visible:outline-2 focus-visible:outline-brand-deep"
          >
            <ArrowLeft strokeWidth={1.8} className="h-4 w-4" />
            Quay lại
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
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-surface font-heading text-lg font-bold text-brand-deep"
              >
                {profile.initials}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-base font-semibold">
                  {profile.displayName}
                </h2>
                <p className="mt-1 break-words text-sm text-text-muted">
                  {profile.username} · {profile.department}
                </p>
              </div>
              <span className="rounded-full border border-brand-deep/20 bg-brand-surface px-3 py-1 text-xs font-semibold text-brand-deep">
                {currentUser?.role || "Tài khoản"}
              </span>
            </section>

            <section
              aria-labelledby="mfa-heading"
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5 sm:px-6">
                <h2
                  id="mfa-heading"
                  className="flex items-center gap-3 font-heading text-lg font-semibold"
                >
                  <Shield strokeWidth={1.8} className="h-5 w-5 text-brand-deep" />
                  Xác thực đa yếu tố (MFA)
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-normal/20 bg-normal-bg px-3 py-1.5 text-xs font-semibold text-normal-deep">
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
                    <h3 className="text-sm font-semibold">
                      Mã khôi phục dự phòng
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-text-muted">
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
                      <span className="text-sm text-text-secondary">
                        mã còn khả dụng
                      </span>
                    </p>
                    <p className="mt-2 text-xs text-text-muted">
                      {codesReplaced
                        ? "Bộ mã mới đã được xác nhận sao lưu."
                        : "Bạn nên lưu bộ mã ở nơi an toàn."}
                    </p>
                  </div>
                  {canRegenerateRecoveryCodes ? (
                    <Button onClick={() => openDialog("recovery-confirm")}>
                      Tạo lại mã khôi phục
                    </Button>
                  ) : (
                    <p className="max-w-xs text-right text-xs leading-relaxed text-text-muted">
                      Tài khoản bác sĩ không được phép tự tạo lại mã khôi phục.
                      Liên hệ Quản trị viên để đặt lại MFA.
                    </p>
                  )}
                </div>
                <div className="flex items-start gap-2 text-xs leading-relaxed text-text-muted">
                  <Info strokeWidth={1.8} className="h-4 w-4 shrink-0" />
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
              <h2 className="font-heading text-base font-semibold text-brand-dark">
                Thêm một lớp bảo vệ
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-text-secondary">
                MFA giúp bảo vệ tài khoản ngay cả khi mật khẩu của bạn bị lộ.
              </p>
              <ul className="mt-5 space-y-4 text-sm text-text-secondary">
                {[
                  "Không chia sẻ mã xác thực với người khác.",
                  "Lưu mã khôi phục tách biệt với thiết bị xác thực.",
                  "Khóa máy trạm khi rời vị trí làm việc.",
                ].map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <Check strokeWidth={1.8} className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" />
                    {text}
                  </li>
                ))}
              </ul>
            </section>
            <p className="px-1 text-xs leading-relaxed text-text-muted">
              Mất thiết bị và không còn mã khôi phục? Liên hệ quản trị viên để
              được hỗ trợ xác minh danh tính và đặt lại MFA.
            </p>
          </aside>
        </div>

        <p className="mt-8 text-center text-xs text-text-muted">
          HPMS · Bảo vệ tài khoản và thông tin sức khỏe của bạn
        </p>
      </main>

      {dialog === "lock" && (
        <WorkstationLockDialog
          profile={profile}
          preview={preview}
          onUnlock={() =>
            finishPreview("Đã xem trước giao diện mở khóa máy trạm.")
          }
          onLogout={() => navigate(PATHS.AUTH.LOGIN)}
        />
      )}
      {dialog === "expiry" && (
        <SessionExpiryDialog
          preview={preview}
          onRenew={() =>
            finishPreview("Đã xem trước giao diện gia hạn phiên làm việc.")
          }
          onLogout={() => navigate(PATHS.AUTH.LOGIN)}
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
