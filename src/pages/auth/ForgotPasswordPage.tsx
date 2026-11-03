import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PatientPasswordResetFlow } from '@/components/auth/PatientPasswordResetFlow';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { SelectInput } from '@/components/ui/SelectInput';
import { TextArea } from '@/components/ui/TextArea';
import { TextInput } from '@/components/ui/TextInput';
import type { PasswordResetReason } from '@/types/account';
import type { VietnameseRole } from '@/types/auth';
import { PATHS } from '@/router/paths';
import { ROLE_OPTIONS } from '@/utils/roles';
import { getRequiredFieldError } from '@/utils/validation';

type Audience = 'patient' | 'staff';

/** Staff cannot self-service: an administrator issues a temporary password (UC-AUTH-06, branch 2c). */
const RESET_STEPS = [
  'Liên hệ Quản trị viên bệnh viện và xác minh danh tính trực tiếp (CCCD hoặc xác nhận từ khoa chủ quản).',
  'Quản trị viên kiểm tra nhân thân và lịch sử đăng nhập trên hệ thống.',
  'Quản trị viên đặt lại mật khẩu; hệ thống sinh mật khẩu khởi tạo và chuyển tới cán bộ qua kênh an toàn.',
  'Đăng nhập bằng mật khẩu khởi tạo, đổi sang mật khẩu mới và hoàn tất thiết lập TOTP ngay phiên đó.',
];

const CONTACTS: { icon: IconName; label: string; value: string }[] = [
  { icon: 'users', label: 'Đầu mối', value: 'Phòng Công nghệ Thông tin (ITT) — Trực hệ thống' },
  { icon: 'phone', label: 'Nhánh nội bộ', value: '801 — 805 (24/7)' },
  { icon: 'mail', label: 'Email bệnh viện', value: 'it-support@hpms.med.vn' },
];

const REASON_OPTIONS: { value: PasswordResetReason; label: string }[] = [
  { value: 'forgot_password', label: 'Quên mật khẩu' },
  { value: 'account_locked', label: 'Tài khoản bị khóa do nhập sai nhiều lần' },
  { value: 'lost_authenticator_device', label: 'Mất thiết bị / ứng dụng xác thực' },
];

const DEMO_TICKET_ID = 'YCA-2611-0042';

const AUDIENCE_OPTIONS: { value: Audience; label: string; hint: string }[] = [
  { value: 'patient', label: 'Bệnh nhân / Thân nhân', hint: 'Tự đặt lại bằng mã OTP gửi qua tin nhắn SMS.' },
  { value: 'staff', label: 'Nhân viên y tế & Quản trị viên', hint: 'Quản trị viên đặt lại sau khi xác minh danh tính.' },
];

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [audience, setAudience] = useState<Audience>('patient');
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<VietnameseRole | 'all'>('all');
  const [reason, setReason] = useState<PasswordResetReason>('forgot_password');
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ identifier?: string; contact?: string }>({});
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // UI milestone: presentation checks only. Ticket creation happens on the backend.
    const nextErrors = {
      identifier: getRequiredFieldError(identifier, 'Tên đăng nhập hoặc mã định danh'),
      contact: getRequiredFieldError(contact, 'Email hoặc số điện thoại liên hệ'),
    };
    setErrors(nextErrors);
    if (!nextErrors.identifier && !nextErrors.contact) setSubmitted(true);
  };

  const selectedHint = AUDIENCE_OPTIONS.find((option) => option.value === audience)?.hint;

  return (
    <AuthLayout
      title="Quên mật khẩu hoặc tài khoản bị khóa"
      description="Bệnh nhân và Thân nhân tự đặt lại bằng mã OTP qua SMS. Nhân viên y tế và Quản trị viên làm việc trực tiếp với Quản trị viên hệ thống."
      footer={
        <>
          <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {audience === 'patient'
              ? 'Mã OTP gửi tới số điện thoại đã đăng ký trong hồ sơ; không gửi tới số lạ.'
              : 'Yêu cầu hỗ trợ chỉ mở phiên đặt lại mật khẩu; không hiển thị mật khẩu hiện tại.'}
          </span>
        </>
      }
    >
      <div className="space-y-6">
        <div
          role="group"
          aria-label="Bạn là đối tượng nào"
          className="grid gap-2 rounded-xl border border-border-subtle bg-canvas p-2 sm:grid-cols-2"
        >
          {AUDIENCE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={audience === option.value}
              onClick={() => setAudience(option.value)}
              className={`rounded-lg px-4 py-3 text-left heading-card transition-colors ${
                audience === option.value
                  ? 'bg-brand-primary text-surface'
                  : 'bg-surface text-text-secondary hover:bg-subsurface'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="caption-meta text-text-muted">{selectedHint}</p>

        {audience === 'patient' ? (
          <PatientPasswordResetFlow />
        ) : (
          <div className="space-y-6">
            <Alert tone="warning" title="Chỉ áp dụng cho cán bộ hệ thống">
              Bác sĩ, Điều dưỡng, KTV Cận lâm sàng, Nhân viên tiếp đón và Quản trị viên không có luồng tự đặt lại.
              Quản trị viên là người duy nhất cấp lại mật khẩu khởi tạo, và tài khoản buộc đổi mật khẩu ở lần đăng
              nhập kế tiếp. Bệnh nhân và Thân nhân có luồng riêng qua OTP tin nhắn.
            </Alert>

            <section aria-labelledby="reset-process" className="rounded-xl border border-border-subtle bg-canvas p-5">
              <h2 id="reset-process" className="heading-card text-text-primary">
                Quy trình đặt lại mật khẩu dành cho cán bộ
              </h2>
              <ol className="mt-4 space-y-3">
                {RESET_STEPS.map((step, index) => (
                  <li key={step} className="flex gap-3 body-clinical text-text-secondary">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-surface label-ui text-brand-deep">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>

            <dl className="grid gap-3 sm:grid-cols-3">
              {CONTACTS.map((contactItem) => (
                <div key={contactItem.label} className="rounded-lg border border-border-subtle bg-surface p-4">
                  <dt className="flex items-center gap-2 label-ui text-text-muted">
                    <Icon name={contactItem.icon} className="h-4 w-4" />
                    {contactItem.label}
                  </dt>
                  <dd className="mt-1.5 body-clinical text-text-primary">{contactItem.value}</dd>
                </div>
              ))}
            </dl>

            {submitted ? (
              <Alert tone="success" title="Đã ghi nhận yêu cầu hỗ trợ">
                <p>
                  Mã theo dõi: <strong className="mono-data">{DEMO_TICKET_ID}</strong>. Quản trị viên sẽ liên hệ qua{' '}
                  {contact} trong vòng 30 phút làm việc.
                </p>
                <p className="mt-1">Mật khẩu của bạn chưa thay đổi cho tới khi hoàn tất xác minh danh tính.</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setSubmitted(false)}>
                    Gửi yêu cầu khác
                  </Button>
                  <Button size="sm" onClick={() => navigate(PATHS.AUTH.LOGIN)}>
                    Quay lại đăng nhập
                  </Button>
                </div>
              </Alert>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <TextInput
                  label="Tên đăng nhập / Mã nhân viên"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="vd: nv-26-004 hoặc dat.nguyen"
                  autoComplete="username"
                  error={errors.identifier}
                  required
                  hint="Quản trị viên dùng mã này để tìm đúng tài khoản trước khi đặt lại."
                />
                <SelectInput
                  label="Vai trò tài khoản"
                  value={role}
                  onChange={(event) => setRole(event.target.value as VietnameseRole | 'all')}
                  options={[{ value: 'all', label: 'Tất cả vai trò' }, ...ROLE_OPTIONS]}
                  hint="Giúp bộ phận ITT định tuyến yêu cầu tới đúng khoa chủ quản."
                />
                <SelectInput
                  label="Lý do yêu cầu"
                  value={reason}
                  onChange={(event) => setReason(event.target.value as PasswordResetReason)}
                  options={REASON_OPTIONS}
                />
                <TextInput
                  label="Email hoặc số điện thoại liên hệ"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  placeholder="kiet.nguyen@hpms.med.vn hoặc 0901 234 561"
                  error={errors.contact}
                  required
                />
                <TextArea
                  label="Ghi chú cho Quản trị viên"
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder=" vd: tài khoản khóa lúc 10:05 khi bàn giao ca trực."
                />
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Link
                    to={PATHS.AUTH.LOGIN}
                    className="inline-flex items-center justify-center rounded-lg px-4 py-2.5 heading-card text-text-secondary transition-colors hover:bg-subsurface"
                  >
                    Quay lại đăng nhập
                  </Link>
                  <Button type="submit" icon="mail">
                    Gửi yêu cầu hỗ trợ
                  </Button>
                </div>
              </form>
            )}

            <p className="caption-meta text-text-muted">
              Giai đoạn giao diện: mẫu biểu chỉ hiển thị, chưa gửi dữ liệu đi đâu. Khi tích hợp backend, nút gửi sẽ tạo
              một yêu cầu hỗ trợ ở trạng thái chờ xác minh.
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
