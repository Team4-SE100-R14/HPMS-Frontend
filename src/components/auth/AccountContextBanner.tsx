import { Link } from 'react-router-dom';
import { PATHS } from '@/router/paths';
import type { ManagedAccount } from '@/types/account';
import { ROLE_LABELS } from '@/utils/roles';

function initials(fullName: string): string {
  return fullName
    .split(' ')
    .slice(-2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();
}

/** Identity strip used by every mid-login step. */
export function AccountContextBanner({ account }: { account: ManagedAccount }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-canvas px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-surface label-ui text-brand-deep"
        >
          {initials(account.fullName)}
        </span>
        <div className="min-w-0">
          <p className="truncate heading-card text-text-primary">
            {account.fullName} · {ROLE_LABELS[account.role]}
          </p>
          <p className="truncate mono-xs text-text-muted">
            {account.username} · {account.id}
          </p>
        </div>
      </div>
      <Link to={PATHS.AUTH.LOGIN} className="label-ui text-brand-deep hover:underline">
        Không phải bạn? Quay lại đăng nhập
      </Link>
    </div>
  );
}

export default AccountContextBanner;
