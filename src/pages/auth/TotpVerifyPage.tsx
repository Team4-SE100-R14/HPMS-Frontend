import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PATHS } from '@/router/paths';
import { AccountContextBanner } from '@/components/auth/AccountContextBanner';
import { TotpCodeInput } from '@/components/auth/TotpCodeInput';
import { TotpCountdownRing } from '@/components/auth/TotpCountdownRing';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { DEMO_TOTP_ENROLLED_ACCOUNT } from '@/utils/staffDirectory';
import { DEMO_TOTP_CODE, TOTP_WINDOW_REMAINING_SECONDS, normalizeRecoveryCode } from '@/utils/totp';
import { isSixDigitCode, isWellFormedRecoveryCode } from '@/utils/validation';

type VerifyMode = 'totp' | 'recovery';

/** Step 2 of the login flow for accounts that already finished TOTP enrollment. */
export function TotpVerifyPage() {
  const [mode, setMode] = useState<VerifyMode>('totp');
  const [code, setCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [verified, setVerified] = useState(false);

  const canSubmit = mode === 'totp' ? isSixDigitCode(code) : isWellFormedRecoveryCode(recoveryCode);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // UI milestone: the backend validates the code and issues the session.
    setVerified(true);
  };

  const switchMode = (nextMode: VerifyMode) => {
    setMode(nextMode);
    setCode('');
    setRecoveryCode('');
    setVerified(false);
  };

  return (
    <AuthLayout
      title="Xác thực hai lớp"
      description="Nhập mã 6 số từ ứng dụng xác thực để tiếp tục phiên đăng nhập."
    >
      <div className="space-y-6">
        <AccountContextBanner account={DEMO_TOTP_ENROLLED_ACCOUNT} />

        {verified ? (
          <Alert tone="success" title="Đã xác thực (minh họa)">
            <p>
              Màn hình dashboard theo vai trò sẽ được nối trong giai đoạn tích hợp backend. Quay lại{' '}
              <button
                type="button"
                onClick={() => setVerified(false)}
                className="font-semibold underline underline-offset-2"
              >
                màn hình nhập mã
              </button>{' '}
              để xem lại luồng.
            </p>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {mode === 'totp' ? (
              <div className="space-y-5">
                <div>
                  <p className="mb-4 text-center text-sm font-medium text-text-secondary">Mã xác thực 6 chữ số</p>
                  <TotpCodeInput value={code} onChange={setCode} describedBy="totp-hint" />
                </div>
                <TotpCountdownRing remainingSeconds={TOTP_WINDOW_REMAINING_SECONDS} />
              </div>
            ) : (
              <TextInput
                label="Mã khôi phục dự phòng"
                value={recoveryCode}
                onChange={(event) => setRecoveryCode(normalizeRecoveryCode(event.target.value))}
                placeholder="K7QD-3MXF6P"
                autoComplete="off"
                maxLength={11}
                className="font-mono tracking-wider"
                hint="Mỗi mã chỉ dùng một lần. Dấu gạch nối không tính vào 10 ký tự."
              />
            )}

            <Button type="submit" fullWidth icon="shield" disabled={!canSubmit}>
              Xác thực &amp; vào hệ thống
            </Button>
          </form>
        )}

        <div className="space-y-2 border-t border-border-subtle pt-5 text-center">
          <button
            type="button"
            onClick={() => switchMode(mode === 'totp' ? 'recovery' : 'totp')}
            className="text-sm font-medium text-brand-deep hover:underline"
          >
            {mode === 'totp' ? 'Dùng mã khôi phục dự phòng' : 'Quay lại mã xác thực 6 số'}
          </button>
          <p id="totp-hint" className="text-xs leading-relaxed text-text-muted">
            Nhập sai quá 3 lần, hệ thống sẽ hủy phiên và yêu cầu đăng nhập lại. Mã minh họa cho giai đoạn giao diện:{' '}
            <strong className="font-mono">{DEMO_TOTP_CODE}</strong>.
          </p>
          <p className="text-xs leading-relaxed text-text-muted">
            Chưa cài ứng dụng xác thực? Xem lại{' '}
            <Link to={PATHS.AUTH.MFA_SETUP} className="font-medium text-brand-deep hover:underline">
              màn hình thiết lập TOTP
            </Link>
            .
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}

export default TotpVerifyPage;
