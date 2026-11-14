import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Button from '@/components/ui/Button';
import {
  ArrowLeft,
  Check,
  Clock,
  Info,
  Key,
  Lock,
  Shield,
} from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { SecurityHeader } from '@/components/security/SecurityHeader';
import { WorkstationLockDialog } from '@/components/security/WorkstationLockDialog';
import { SessionExpiryDialog } from '@/components/security/SessionExpiryDialog';
import {
  RecoveryCodesDialog,
  RecoveryConfirmDialog,
} from '@/components/security/RecoveryCodesDialogs';
import { securityProfile } from '@/components/security/securityFixtures';
import { PATHS } from '@/router/paths';
import type { SecurityDialog, SecurityPreviewState } from '@/types/security';

export default function AccountSecurityPage() {
  const [dialog, setDialog] = useState<SecurityDialog>(null);
  const [preview, setPreview] = useState<SecurityPreviewState>('default');
  const [notice, setNotice] = useState('');
  const [codesReplaced, setCodesReplaced] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const isPatient =
    searchParams.get('role') === 'patient' ||
    searchParams.get('from') === 'patient' ||
    (location.state as { from?: string; role?: string } | null)?.from ===
      PATHS.PATIENT.PORTAL ||
    (location.state as { from?: string; role?: string } | null)?.role ===
      'patient' ||
    (() => {
      try {
        const session =
          sessionStorage.getItem('hpms-demo-session') ||
          localStorage.getItem('hpms-demo-session');
        if (session) {
          const parsed = JSON.parse(session);
          if (
            parsed?.id?.toLowerCase().startsWith('bn-') ||
            parsed?.role === 'patient'
          ) {
            return true;
          }
        }
        if (sessionStorage.getItem('hpms-patient-pii-unmasked') !== null) {
          return true;
        }
      } catch {
        // ignore
      }
      return false;
    })();

  const openDialog = (next: SecurityDialog) => {
    setNotice('');
    setDialog(next);
  };
  const finishPreview = (message: string) => {
    setDialog(null);
    setNotice(message);
  };

  return (
    <div className="min-h-screen bg-canvas">
      <SecurityHeader profile={securityProfile} />
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-10">
        <nav
          aria-label="Đường dẫn"
          className="mb-8 flex items-center gap-2 text-xs text-text-muted"
        >
          {isPatient && (
            <>
              <Link
                to={PATHS.PATIENT.PORTAL}
                className="rounded hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-brand-deep"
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
            to={isPatient ? PATHS.PATIENT.PORTAL : PATHS.AUTH.LOGIN}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand-deep hover:bg-brand-surface focus-visible:outline-2 focus-visible:outline-brand-deep"
          >
            <ArrowLeft strokeWidth={1.8} className="h-4 w-4" />
            {isPatient ? 'Quay lại Cổng bệnh nhân' : 'Quay lại đăng nhập'}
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
                {securityProfile.initials}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-base font-semibold">
                  {securityProfile.displayName}
                </h2>
                <p className="mt-1 break-words text-sm text-text-muted">
                  {securityProfile.username} · {securityProfile.department}
                </p>
              </div>
              <span className="rounded-full border border-role-doctor-border bg-role-doctor-bg px-3 py-1 text-xs font-semibold text-role-doctor">
                Bác sĩ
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
                        ? 'Bộ mã mới đã được xác nhận sao lưu.'
                        : 'Bạn nên lưu bộ mã ở nơi an toàn.'}
                    </p>
                  </div>
                  <Button onClick={() => openDialog('recovery-confirm')}>
                    Tạo lại mã khôi phục
                  </Button>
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
                  'Không chia sẻ mã xác thực với người khác.',
                  'Lưu mã khôi phục tách biệt với thiết bị xác thực.',
                  'Khóa máy trạm khi rời vị trí làm việc.',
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

        <section
          aria-labelledby="preview-heading"
          className="mt-9 rounded-xl border border-dashed border-border-strong bg-surface p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2
                id="preview-heading"
                className="text-sm font-semibold text-text-secondary"
              >
                Xem trước giao diện bảo mật
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-text-muted">
                Dữ liệu minh họa. Các thao tác chỉ chuyển giao diện, không xác
                thực tài khoản hoặc thay đổi phiên làm việc thực tế.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-text-secondary">
              Kịch bản
              <select
                value={preview}
                onChange={(event) =>
                  setPreview(event.target.value as SecurityPreviewState)
                }
                className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-brand-deep"
              >
                <option value="default">Mặc định</option>
                <option value="error">Lỗi</option>
                <option value="loading">Đang xử lý</option>
                <option value="expired">Đã hết hạn (phiên)</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => openDialog('lock')}>
              <Lock strokeWidth={1.8} className="h-4 w-4" />
              Khóa máy trạm
            </Button>
            <Button variant="secondary" onClick={() => openDialog('expiry')}>
              <Clock strokeWidth={1.8} className="h-4 w-4" />
              Hết hạn phiên
            </Button>
            <Link
              to={PATHS.AUTH.AUTHENTICATOR_SETUP}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-text-secondary hover:bg-subsurface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
            >
              <Shield strokeWidth={1.8} className="h-4 w-4" />
              Đăng ký Authenticator
            </Link>
          </div>
        </section>
        <p className="mt-8 text-center text-xs text-text-muted">
          HPMS · Bảo vệ tài khoản và thông tin sức khỏe của bạn
        </p>
      </main>

      {dialog === 'lock' && (
        <WorkstationLockDialog
          profile={securityProfile}
          preview={preview}
          onUnlock={() =>
            finishPreview('Đã xem trước giao diện mở khóa máy trạm.')
          }
          onLogout={() => navigate(PATHS.AUTH.LOGIN)}
        />
      )}
      {dialog === 'expiry' && (
        <SessionExpiryDialog
          preview={preview}
          onRenew={() =>
            finishPreview('Đã xem trước giao diện gia hạn phiên làm việc.')
          }
          onLogout={() => navigate(PATHS.AUTH.LOGIN)}
        />
      )}
      {dialog === 'recovery-confirm' && (
        <RecoveryConfirmDialog
          preview={preview}
          onClose={() => setDialog(null)}
          onContinue={() => setDialog('recovery-codes')}
        />
      )}
      {dialog === 'recovery-codes' && (
        <RecoveryCodesDialog
          onDone={() => {
            setCodesReplaced(true);
            finishPreview(
              'Đã hoàn tất xem trước bộ mã khôi phục mới và xác nhận sao lưu.',
            );
          }}
        />
      )}
    </div>
  );
}
