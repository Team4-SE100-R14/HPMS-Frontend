import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CheckboxInput } from '@/components/ui/CheckboxInput';
import { Icon } from '@/components/ui/Icon';
import { RECOVERY_CODE_COUNT } from '@/utils/totp';

type RecoveryCodeListProps = {
  codes: readonly string[];
  acknowledged: boolean;
  onAcknowledge: (acknowledged: boolean) => void;
};

/** Single-use backup codes, displayed once immediately after TOTP enrollment. */
export function RecoveryCodeList({ codes, acknowledged, onAcknowledge }: RecoveryCodeListProps) {
  const [copied, setCopied] = useState(false);

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border-subtle bg-canvas p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 rounded-full bg-normal-bg px-3 py-1 text-xs font-semibold text-normal">
          <Icon name="check" className="h-3.5 w-3.5" />
          Đã tạo {RECOVERY_CODE_COUNT}/{RECOVERY_CODE_COUNT} mã khôi phục
        </p>
        <Button variant="secondary" size="sm" icon={copied ? 'check' : 'copy'} onClick={copyAll}>
          {copied ? 'Đã sao chép' : 'Sao chép tất cả'}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-text-muted">
        Mỗi mã gồm 10 ký tự và chỉ dùng một lần, để đăng nhập khẩn cấp khi bạn mất điện thoại. Đây là bộ mã minh
        họa, không dùng cho tài khoản thật.
      </p>
      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Danh sách mã khôi phục">
        {codes.map((code, index) => (
          <li
            key={code}
            className="flex items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-mono text-xs font-semibold text-text-primary sm:text-sm"
          >
            <span className="w-5 shrink-0 text-right font-sans font-normal text-text-muted">{index + 1}.</span>
            {code}
          </li>
        ))}
      </ul>
      <CheckboxInput
        label="Tôi xác nhận đã lưu 8 mã khôi phục này ở nơi bảo mật."
        checked={acknowledged}
        onChange={onAcknowledge}
      />
    </div>
  );
}

export default RecoveryCodeList;
