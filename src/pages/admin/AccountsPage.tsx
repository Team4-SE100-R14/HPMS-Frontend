import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PATHS } from '@/router/paths';
import { AccountFilterBar } from '@/components/account/AccountFilterBar';
import { AccountsTable } from '@/components/account/AccountsTable';
import { CreateAccountModal } from '@/components/account/CreateAccountModal';
import { ResetPasswordModal } from '@/components/account/ResetPasswordModal';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import type { AccountFilter, ManagedAccount } from '@/types/account';
import { DEMO_ACCOUNTS } from '@/utils/staffDirectory';

const INITIAL_FILTER: AccountFilter = { query: '', role: 'all', status: 'all' };

/**
 * Account provisioning screen for an administrator: directory, filters,
 * create-account dialog and the admin-only password reset.
 */
export function AccountsPage() {
  const [filter, setFilter] = useState<AccountFilter>(INITIAL_FILTER);
  const [createdAccounts, setCreatedAccounts] = useState<ManagedAccount[]>([]);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<ManagedAccount | undefined>();

  const accounts = useMemo(() => [...createdAccounts, ...DEMO_ACCOUNTS], [createdAccounts]);

  const visibleAccounts = useMemo(() => {
    const query = filter.query.trim().toLocaleLowerCase('vi');
    return accounts.filter((account) => {
      const matchesQuery =
        !query ||
        [account.fullName, account.username, account.id, account.email].some((value) =>
          value.toLocaleLowerCase('vi').includes(query),
        );
      const matchesRole = filter.role === 'all' || account.role === filter.role;
      const matchesStatus = filter.status === 'all' || account.status === filter.status;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [accounts, filter]);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-deep text-surface">
              <Icon name="heart" className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-text-primary">HPMS</p>
              <p className="text-xs text-text-muted">Quản trị hệ thống &amp; phân quyền</p>
            </div>
          </div>
          <Link to={PATHS.AUTH.LOGIN} className="text-sm font-medium text-brand-deep hover:underline">
            Quay lại đăng nhập
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-brand-deep">Quản trị danh tính &amp; phân quyền</p>
            <h1 className="text-2xl font-semibold text-text-primary">Quản lý tài khoản người dùng</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-muted">
              Cấp tài khoản cho từng vai trò, giới hạn phạm vi theo khoa và đặt lại mật khẩu sau khi xác minh danh
              tính.
            </p>
          </div>
          <Button icon="plus" onClick={() => setCreateOpen(true)}>
            Tạo tài khoản mới
          </Button>
        </div>

        <div className="mb-5">
          <Alert tone="info">
            Giai đoạn giao diện: bảng dùng dữ liệu mẫu, chưa gọi API. Lọc và tìm kiếm chạy ngay trên màn hình; các
            nút tạo / đặt lại chỉ điều hướng luồng.
          </Alert>
        </div>

        <div className="mb-4">
          <AccountFilterBar filter={filter} onChange={setFilter} />
        </div>

        <AccountsTable accounts={visibleAccounts} onResetPassword={setResetTarget} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-none border-t border-border-subtle bg-surface px-5 py-3 text-xs text-text-muted">
          <p>
            Hiển thị {visibleAccounts.length} / {accounts.length} tài khoản mẫu
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Trang trước"
              disabled
              className="rounded-md border border-border-subtle bg-surface p-1.5 text-text-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="chevronLeft" className="h-4 w-4" />
            </button>
            <span className="font-medium text-text-secondary">Trang 1 / 1</span>
            <button
              type="button"
              aria-label="Trang sau"
              disabled
              className="rounded-md border border-border-subtle bg-surface p-1.5 text-text-secondary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="chevronRight" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>

      {isCreateOpen && (
        <CreateAccountModal
          onClose={() => setCreateOpen(false)}
          onCreated={(account) => setCreatedAccounts((current) => [account, ...current])}
        />
      )}

      {resetTarget && <ResetPasswordModal account={resetTarget} onClose={() => setResetTarget(undefined)} />}
    </div>
  );
}

export default AccountsPage;
