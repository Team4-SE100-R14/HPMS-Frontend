import { useState } from 'react';
import qrPlaceholder from '@/assets/totp-qr-placeholder.svg';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { DEMO_TOTP_SECRET_BASE32, buildOtpauthUri, formatSecretGroups } from '@/utils/totp';

/**
 * Enrollment helper shown on the first login. The QR image is a placeholder asset:
 * after backend integration it is rendered from the real `otpauth://` URI the API returns.
 */
export function TotpEnrollmentCard({ accountIdentifier }: { accountIdentifier: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_TOTP_SECRET_BASE32);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border-subtle bg-canvas p-5">
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <div className="flex h-44 w-44 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <img src={qrPlaceholder} alt="Mã QR thiết lập ứng dụng xác thực HPMS" className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-sm leading-relaxed text-text-secondary">
            Mở Google Authenticator hoặc Microsoft Authenticator, chọn <strong>Thêm tài khoản</strong> rồi quét mã
            bên trái.
          </p>
          <div>
            <p className="text-xs font-semibold text-text-secondary">Khóa bí mật (Base32)</p>
            <p className="mt-1 break-all font-mono text-xs text-text-primary">
              {formatSecretGroups(DEMO_TOTP_SECRET_BASE32)}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={copied ? 'check' : 'copy'}
            onClick={copySecret}
            aria-live="polite"
          >
            {copied ? 'Đã sao chép khóa' : 'Sao chép khóa nhập thủ công'}
          </Button>
          <p role="status" className="text-xs leading-relaxed text-text-muted">
            {copyFailed
              ? 'Trình duyệt chặn bảng nhớ tạm. Hãy chọn và sao chép khóa ở trên.'
              : 'Hoặc nhập khóa này thủ công vào ứng dụng xác thực.'}
          </p>
        </div>
      </div>
      <div className="flex items-start gap-2 border-t border-border-subtle pt-4 text-xs leading-relaxed text-text-muted">
        <Icon name="device" className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="min-w-0 break-all">
          Dải liên kết thiết lập: <span className="font-mono">{buildOtpauthUri(accountIdentifier)}</span>
        </p>
      </div>
    </div>
  );
}

export default TotpEnrollmentCard;
