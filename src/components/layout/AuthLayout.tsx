import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PATHS } from '@/router/paths';
import { Icon } from '@/components/ui/Icon';

const SECURITY_POINTS = [
  { icon: 'lock', label: 'Phiên đăng nhập có thời hạn và tự khóa màn hình khi rời bàn' },
  { icon: 'shield', label: 'Bắt buộc xác thực hai lớp TOTP với mọi tài khoản' },
  { icon: 'users', label: 'Phân quyền theo vai trò (RBAC) và giới hạn phạm vi khoa' },
] as const;

type AuthLayoutProps = {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
};

/** Split-screen shell shared by the login, recovery and two-factor screens. */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  const headingId = useId();

  return (
    <main className="flex min-h-screen bg-canvas">
      <aside className="hidden w-full max-w-md shrink-0 flex-col justify-between bg-brand-deep px-10 py-12 text-surface lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface/15">
              <Icon name="heart" className="h-6 w-6" />
            </div>
            <div>
              <p className="text-lg font-bold leading-tight">HPMS</p>
              <p className="text-xs text-surface/70">Hospital &amp; Patient Management System</p>
            </div>
          </div>
          <h2 className="mt-10 text-2xl font-semibold leading-snug">
            Không gian làm việc lâm sàng tập trung, một điểm truy cập cho toàn bệnh viện.
          </h2>
          <ul className="mt-8 space-y-4">
            {SECURITY_POINTS.map((point) => (
              <li key={point.label} className="flex items-start gap-3 text-sm leading-relaxed text-surface/85">
                <Icon name={point.icon} className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{point.label}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs leading-relaxed text-surface/60">
          Mọi hành vi truy cập đều được ghi nhật ký kiểm toán. Không nhập dữ liệu bệnh nhân thật vào tài khoản
          minh họa.
        </p>
      </aside>

      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-xl">
          <Link to={PATHS.AUTH.LOGIN} className="mb-7 flex items-center justify-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-deep text-surface">
              <Icon name="heart" className="h-6 w-6" />
            </div>
            <div>
              <p className="text-lg font-bold leading-tight text-text-primary">HPMS</p>
              <p className="text-xs text-text-muted">Hệ thống Quản lý Bệnh viện &amp; Bệnh nhân</p>
            </div>
          </Link>

          <section
            aria-labelledby={headingId}
            className="animate-fade-in rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-sm sm:p-8"
          >
            <header className="mb-6">
              <h1 id={headingId} className="text-2xl font-semibold text-text-primary">
                {title}
              </h1>
              {description && <p className="mt-2 text-sm leading-relaxed text-text-muted">{description}</p>}
            </header>
            {children}
          </section>

          <footer className="mt-6 flex items-start justify-center gap-2 text-center text-xs leading-relaxed text-text-muted">
            <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0" />
            {footer ?? 'Hệ thống Quản lý Bệnh viện & Bệnh nhân HPMS — truyền tải qua TLS 1.3'}
          </footer>
        </div>
      </div>
    </main>
  );
}

export default AuthLayout;
