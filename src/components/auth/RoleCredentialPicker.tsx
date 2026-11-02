import { Icon } from '@/components/ui/Icon';
import type { ManagedAccount } from '@/types/account';
import { ROLE_LABELS } from '@/utils/roles';

type RoleCredentialPickerProps = {
  accounts: readonly ManagedAccount[];
  selectedId?: string;
  onSelect: (account: ManagedAccount) => void;
};

/** One-click demo identities so reviewers can reach each role's screens. */
export function RoleCredentialPicker({ accounts, selectedId, onSelect }: RoleCredentialPickerProps) {
  return (
    <div>
      <p className="mb-3 text-xs font-medium text-text-muted">Chọn vai trò đăng nhập</p>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Vai trò đăng nhập">
        {accounts.map((account) => {
          const selected = account.id === selectedId;
          return (
            <button
              key={account.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(account)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                selected
                  ? 'border-brand-primary bg-brand-surface text-brand-deep'
                  : 'border-border-subtle bg-surface text-text-secondary hover:bg-subsurface'
              }`}
            >
              <Icon name={selected ? 'check' : 'user'} className="h-3.5 w-3.5" />
              {ROLE_LABELS[account.role]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default RoleCredentialPicker;
