import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import type { AccountStatus, ManagedAccount } from '@/types/account';
import { ACCOUNT_STATUS_LABELS, ROLE_LABELS } from '@/utils/roles';

const STATUS_TONES: Record<AccountStatus, BadgeTone> = {
  active: 'normal',
  locked: 'critical',
  pending_activation: 'warning',
};

const COLUMNS = ['Tài khoản', 'Vai trò', 'Khoa / Phòng', 'Trạng thái', 'TOTP', 'Đăng nhập cuối', 'Thao tác'];

type AccountsTableProps = {
  accounts: readonly ManagedAccount[];
  onResetPassword: (account: ManagedAccount) => void;
};

export function AccountsTable({ accounts, onResetPassword }: AccountsTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-border-subtle bg-canvas text-xs text-text-muted">
            <tr>
              {COLUMNS.map((column) => (
                <th key={column} className="whitespace-nowrap px-5 py-3 font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr
                key={account.id}
                className="border-b border-border-subtle last:border-0 hover:bg-subsurface/60"
              >
                <td className="px-5 py-4">
                  <p className="font-semibold text-text-primary">
                    {account.fullName}
                    {account.isCurrentUser && (
                      <span className="ml-2 rounded-full bg-brand-surface px-2 py-0.5 text-xs font-medium text-brand-deep">
                        đang đăng nhập
                      </span>
                    )}
                  </p>
                  <p className="mt-1 font-mono text-xs text-text-muted">
                    {account.username} · {account.id}
                  </p>
                </td>
                <td className="px-5 py-4 text-text-secondary">{ROLE_LABELS[account.role]}</td>
                <td className="px-5 py-4 text-text-secondary">{account.department}</td>
                <td className="px-5 py-4">
                  <StatusBadge tone={STATUS_TONES[account.status]} label={ACCOUNT_STATUS_LABELS[account.status]} />
                  {account.lockedUntilLabel && (
                    <p className="mt-1.5 font-mono text-xs text-text-muted">mở khóa sau {account.lockedUntilLabel}</p>
                  )}
                </td>
                <td className="px-5 py-4">
                  <StatusBadge
                    withDot={false}
                    tone={account.totpStatus === 'enrolled' ? 'normal' : 'warning'}
                    label={account.totpStatus === 'enrolled' ? 'Đã bật' : 'Chưa thiết lập'}
                  />
                  <p className="mt-1.5 font-mono text-xs text-text-muted">{account.recoveryCodesLeft}/8 mã còn lại</p>
                </td>
                <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-text-secondary">
                  {account.lastLoginAt}
                </td>
                <td className="px-5 py-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="refresh"
                    onClick={() => onResetPassword(account)}
                    title="Chỉ đặt lại sau khi đã xác minh danh tính trực tiếp"
                  >
                    Đặt lại mật khẩu
                  </Button>
                </td>
              </tr>
            ))}
            {accounts.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="px-5 py-12 text-center text-sm text-text-muted">
                  Không tìm thấy tài khoản phù hợp với bộ lọc hiện tại.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AccountsTable;
