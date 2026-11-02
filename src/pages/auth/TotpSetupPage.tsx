import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '@/router/paths';
import { AccountContextBanner } from '@/components/auth/AccountContextBanner';
import { RecoveryCodeList } from '@/components/auth/RecoveryCodeList';
import { TotpCodeInput } from '@/components/auth/TotpCodeInput';
import { TotpEnrollmentCard } from '@/components/auth/TotpEnrollmentCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { DEMO_FIRST_LOGIN_ACCOUNT } from '@/utils/staffDirectory';
import { DEMO_RECOVERY_CODES, DEMO_TOTP_CODE, TOTP_WINDOW_REMAINING_SECONDS } from '@/utils/totp';
import { isSixDigitCode } from '@/utils/validation';

type SetupPhase = 'enroll' | 'recovery';

/**
 * First-login TOTP enrollment. Mandatory by policy, so the screen offers no "skip" action:
 * leaving it revokes the pending session on the backend.
 */
export function TotpSetupPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<SetupPhase>('enroll');
  const [code, setCode] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);

  const confirmCode = () => setPhase('recovery');

  const finish = () => navigate(PATHS.AUTH.MFA_VERIFY);

  return (
    <AuthLayout
      title="Thiết lập xác thực hai lớp (TOTP)"
      description="Đây là lần đăng nhập đầu tiên của tài khoản. Hoàn tất thiết lập để mở quyền truy cập."
    >
      <div className="space-y-6">
        <AccountContextBanner account={DEMO_FIRST_LOGIN_ACCOUNT} />

        <Alert tone="warning" title="Không thể bỏ qua bước này">
          Mọi tài khoản — gồm Quản trị viên, Bác sĩ, Điều dưỡng, KTV Cận lâm sàng, Tiếp đón và Bệnh nhân — phải bật
          TOTP trước khi dùng chức năng. Phiên đang ở trạng thái chờ xác thực và sẽ bị hủy nếu bạn rời màn hình.
        </Alert>

        <ol className="space-y-6">
          <li className="space-y-3">
            <StepLabel index={1} title="Quét mã QR bằng ứng dụng xác thực" active />
            <TotpEnrollmentCard accountIdentifier={DEMO_FIRST_LOGIN_ACCOUNT.id} />
          </li>

          <li className="space-y-3">
            <StepLabel index={2} title="Nhập mã 6 số để kiểm tra" active={phase === 'enroll'} />
            {phase === 'enroll' ? (
              <div className="space-y-4 rounded-xl border border-border-subtle bg-canvas p-5">
                <TotpCodeInput
                  value={code}
                  onChange={setCode}
                  describedBy={code && !isSixDigitCode(code) ? 'setup-code-error' : undefined}
                />
                <p className="text-center text-xs leading-relaxed text-text-muted">
                  Mã minh họa cho giai đoạn giao diện:{' '}
                  <strong className="font-mono">{DEMO_TOTP_CODE}</strong> · cửa sổ mã hiện tại còn{' '}
                  {TOTP_WINDOW_REMAINING_SECONDS}s.
                </p>
                {code && !isSixDigitCode(code) && (
                  <p id="setup-code-error" role="alert" className="text-center text-xs text-critical">
                    Mã xác thực gồm đúng 6 chữ số.
                  </p>
                )}
                <Button fullWidth icon="shield" disabled={!isSixDigitCode(code)} onClick={confirmCode}>
                  Xác minh &amp; nhận mã khôi phục
                </Button>
              </div>
            ) : (
              <Done label="Đã xác minh mã 6 số (minh họa)" />
            )}
          </li>

          <li className="space-y-3">
            <StepLabel index={3} title="Lưu 8 mã khôi phục dự phòng" active={phase === 'recovery'} />
            {phase === 'recovery' ? (
              <div className="space-y-4">
                <RecoveryCodeList
                  codes={DEMO_RECOVERY_CODES}
                  acknowledged={acknowledged}
                  onAcknowledge={setAcknowledged}
                />
                <Button fullWidth icon="check" disabled={!acknowledged} onClick={finish}>
                  Hoàn tất &amp; vào hệ thống
                </Button>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border-subtle bg-canvas p-4 text-sm text-text-muted">
                Bộ mã khôi phục chỉ hiển thị một lần, ngay sau khi bạn xác minh mã 6 số.
              </p>
            )}
          </li>
        </ol>
      </div>
    </AuthLayout>
  );
}

function StepLabel({ index, title, active }: { index: number; title: string; active: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          active ? 'bg-brand-primary text-surface' : 'bg-subsurface text-text-muted'
        }`}
      >
        {index}
      </span>
      <h2 className={`text-sm font-semibold ${active ? 'text-text-primary' : 'text-text-muted'}`}>{title}</h2>
    </div>
  );
}

function Done({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 rounded-lg bg-normal-bg px-4 py-3 text-sm font-medium text-normal">
      <Icon name="check" className="h-4 w-4 shrink-0" />
      {label}
    </p>
  );
}

export default TotpSetupPage;
