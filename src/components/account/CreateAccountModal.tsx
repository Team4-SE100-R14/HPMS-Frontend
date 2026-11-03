import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SelectInput } from '@/components/ui/SelectInput';
import { TextInput } from '@/components/ui/TextInput';
import type { CreateAccountDraft, ManagedAccount } from '@/types/account';
import type { VietnameseRole } from '@/types/auth';
import {
  DEPARTMENT_OPTIONS,
  PROVISIONING_FIELD_LABELS,
  ROLE_LABELS,
  ROLE_OPTIONS,
  ROLE_PROVISIONING,
  type ProvisioningFieldKey,
} from '@/utils/roles';
import {
  getEmailError,
  getIdentityNumberError,
  getPhoneError,
  getRequiredFieldError,
  getUsernameError,
} from '@/utils/validation';

/** Synthetic initial password shown once, mirroring the future backend response. */
const DEMO_INITIAL_PASSWORD = 'Hpms@Temp01';

const EMPTY_DRAFT: CreateAccountDraft = {
  role: 'BacSi',
  fullName: '',
  username: '',
  email: '',
  phone: '',
  identityNumber: '',
  department: DEPARTMENT_OPTIONS[0],
};

type FieldErrors = Partial<Record<keyof CreateAccountDraft, string>>;

type CreateAccountModalProps = {
  onClose: () => void;
  onCreated?: (account: ManagedAccount) => void;
};

export function CreateAccountModal({ onClose, onCreated }: CreateAccountModalProps) {
  const [draft, setDraft] = useState<CreateAccountDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [created, setCreated] = useState(false);

  const provisioning = ROLE_PROVISIONING[draft.role];
  const shows = (field: ProvisioningFieldKey) => provisioning.fields.includes(field);

  const setField = (field: keyof Omit<CreateAccountDraft, 'role'>, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const setRole = (role: VietnameseRole) => setDraft((current) => ({ ...current, role }));

  const validate = (): FieldErrors => ({
    fullName: getRequiredFieldError(draft.fullName, 'Họ và tên'),
    username: shows('username') ? getUsernameError(draft.username) : undefined,
    email: shows('email') ? getEmailError(draft.email) : undefined,
    phone: shows('phone') ? getPhoneError(draft.phone) : undefined,
    identityNumber: shows('identityNumber') ? getIdentityNumberError(draft.identityNumber) : undefined,
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // UI milestone: format checks only; uniqueness and RBAC rules belong to the backend.
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.values(nextErrors).some((message) => !!message)) return;

    setCreated(true);
    onCreated?.({
      id: provisioning.identifierPreview,
      username: draft.username || provisioning.identifierPreview.toLowerCase(),
      fullName: draft.fullName,
      email: draft.email,
      phone: draft.phone,
      role: draft.role,
      department: shows('department') ? draft.department : '—',
      status: 'pending_activation',
      totpStatus: 'not_enrolled',
      recoveryCodesLeft: 0,
      lastLoginAt: '—',
    });
  };

  return (
    <Modal
      title={created ? 'Tài khoản đã được tạo' : 'Cấp tài khoản mới'}
      description={
        created
          ? 'Bản ghi chỉ tồn tại trên giao diện cho tới khi tích hợp backend.'
          : 'Chọn vai trò trước; các trường bắt buộc thay đổi theo nghiệp vụ của từng vai trò.'
      }
      onClose={onClose}
      footer={
        created ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCreated(false)}>
              Tạo tài khoản khác
            </Button>
            <Button onClick={onClose}>Lưu &amp; chuyển mật khẩu khởi tạo</Button>
          </div>
        ) : (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              Hủy bỏ
            </Button>
            <Button type="submit" form="create-account-form" icon="plus" disabled={!provisioning.creatable}>
              Cấp tài khoản &amp; gửi mật khẩu khởi tạo
            </Button>
          </div>
        )
      }
    >
      {created ? (
        <div className="space-y-5 p-6">
          <Alert tone="success" title="Đã tạo tài khoản (minh họa)">
            Mật khẩu khởi tạo chỉ hiển thị một lần và được chuyển tới người dùng qua kênh an toàn; hệ thống không phát
            hành liên kết kích hoạt tự đăng ký. Bản ghi chưa dùng được cho tới lần đăng nhập đầu tiên.
          </Alert>
          <dl className="grid gap-3 sm:grid-cols-2">
            <SummaryRow label="Họ và tên" value={draft.fullName} />
            <SummaryRow label="Vai trò" value={ROLE_LABELS[draft.role]} />
            <SummaryRow label={provisioning.identifierLabel} value={provisioning.identifierPreview} mono />
            <SummaryRow
              label="Tên đăng nhập"
              value={draft.username || provisioning.identifierPreview.toLowerCase()}
              mono
            />
            <SummaryRow label="Mật khẩu khởi tạo" value={DEMO_INITIAL_PASSWORD} mono />
            <SummaryRow label="Trạng thái" value="Chờ đăng nhập lần đầu" />
          </dl>
          <p className="caption-meta text-text-muted">
            Ở lần đăng nhập đầu, người dùng buộc đổi mật khẩu và hoàn tất thiết lập TOTP trước khi dùng bất kỳ chức
            năng nào.
          </p>
        </div>
      ) : (
        <form id="create-account-form" onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectInput
              label="Vai trò tài khoản"
              value={draft.role}
              onChange={(event) => setRole(event.target.value as VietnameseRole)}
              options={ROLE_OPTIONS}
              hint="Mỗi tài khoản chỉ mang một vai trò theo mô hình RBAC."
            />
            <TextInput
              label={provisioning.identifierLabel}
              value={provisioning.identifierPreview}
              disabled
              hint="Hệ thống sinh mã khi lưu, không thể sửa."
            />
          </div>

          <Alert tone={provisioning.creatable ? 'info' : 'danger'}>{provisioning.notice}</Alert>

          <div className="grid gap-5 sm:grid-cols-2">
            <TextInput
              label="Họ và tên"
              value={draft.fullName}
              onChange={(event) => setField('fullName', event.target.value)}
              placeholder="Nguyễn Văn A"
              error={errors.fullName}
              required
              autoComplete="off"
            />
            {shows('username') && (
              <TextInput
                label={PROVISIONING_FIELD_LABELS.username}
                value={draft.username}
                onChange={(event) => setField('username', event.target.value)}
                placeholder="thi.kieu"
                autoCapitalize="none"
                spellCheck={false}
                error={errors.username}
                hint="Tối thiểu 5 ký tự, không khoảng trắng."
                required
              />
            )}
            {shows('email') && (
              <TextInput
                label={PROVISIONING_FIELD_LABELS.email}
                type="email"
                value={draft.email}
                onChange={(event) => setField('email', event.target.value)}
                placeholder="ten@hpms.med.vn"
                error={errors.email}
              />
            )}
            {shows('phone') && (
              <TextInput
                label={PROVISIONING_FIELD_LABELS.phone}
                type="tel"
                value={draft.phone}
                onChange={(event) => setField('phone', event.target.value)}
                placeholder="0901 234 561"
                error={errors.phone}
              />
            )}
            {shows('identityNumber') && (
              <TextInput
                label={PROVISIONING_FIELD_LABELS.identityNumber}
                inputMode="numeric"
                value={draft.identityNumber}
                onChange={(event) => setField('identityNumber', event.target.value)}
                placeholder="079123456789"
                error={errors.identityNumber}
                hint="12 chữ số, dùng để xác minh khi cấp lại mật khẩu."
              />
            )}
            {shows('department') && (
              <SelectInput
                label={PROVISIONING_FIELD_LABELS.department}
                value={draft.department}
                onChange={(event) => setField('department', event.target.value)}
                options={DEPARTMENT_OPTIONS}
              />
            )}
          </div>

          <p className="caption-meta text-text-muted">
            Giai đoạn giao diện: biểu mẫu chưa gọi API, và vai trò Quản trị viên hiển thị thông báo vì nghiệp vụ hiện
            tại chưa cho phép cấp tài khoản Admin ngang hàng.
          </p>
        </form>
      )}
    </Modal>
  );
}

function SummaryRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-border-subtle bg-canvas px-4 py-3">
      <dt className="label-ui text-text-muted">{label}</dt>
      <dd className={`mt-1 ${mono ? 'mono-data' : 'body-clinical'} text-text-primary`}>{value}</dd>
    </div>
  );
}

export default CreateAccountModal;
