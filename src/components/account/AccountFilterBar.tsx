import { Icon } from '@/components/ui/Icon';
import { SelectInput } from '@/components/ui/SelectInput';
import type { AccountFilter, AccountStatus } from '@/types/account';
import type { UserRole } from '@/types/auth';
import { ACCOUNT_STATUS_LABELS, ROLE_LABELS } from '@/utils/roles';

const STATUS_VALUES: AccountStatus[] = ['active', 'locked', 'pending_activation'];

type AccountFilterBarProps = {
  filter: AccountFilter;
  onChange: (filter: AccountFilter) => void;
};

export function AccountFilterBar({ filter, onChange }: AccountFilterBarProps) {
  const update = (patch: Partial<AccountFilter>) => onChange({ ...filter, ...patch });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-4 shadow-sm sm:flex-row sm:items-center">
      <div className="relative min-w-0 flex-1">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <label htmlFor="account-search" className="sr-only">
          Tìm kiếm tài khoản
        </label>
        <input
          id="account-search"
          value={filter.query}
          onChange={(event) => update({ query: event.target.value })}
          placeholder="Tìm theo họ tên, tên đăng nhập hoặc mã định danh..."
          className="w-full rounded-lg border border-border-subtle bg-canvas py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-primary"
        />
      </div>
      <SelectInput
        aria-label="Lọc theo vai trò"
        value={filter.role}
        onChange={(event) => update({ role: event.target.value as UserRole | 'all' })}
        className="sm:w-56"
        options={[
          { value: 'all', label: 'Tất cả vai trò' },
          ...(Object.entries(ROLE_LABELS) as [UserRole, string][]).map(([value, label]) => ({ value, label })),
        ]}
      />
      <SelectInput
        aria-label="Lọc theo trạng thái"
        value={filter.status}
        onChange={(event) => update({ status: event.target.value as AccountStatus | 'all' })}
        className="sm:w-48"
        options={[
          { value: 'all', label: 'Mọi trạng thái' },
          ...STATUS_VALUES.map((value) => ({ value, label: ACCOUNT_STATUS_LABELS[value] })),
        ]}
      />
    </div>
  );
}

export default AccountFilterBar;
