import type { AccountStatus } from '@/types/account';
import type { UserRole } from '@/types/auth';

/** Vietnamese labels used across the auth and administration screens. */
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Quản trị viên',
  physician: 'Bác sĩ',
  nurse: 'Điều dưỡng',
  paraclinical_tech: 'KTV Cận lâm sàng',
  receptionist: 'Nhân viên tiếp đón',
  patient: 'Bệnh nhân',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Đang hoạt động',
  locked: 'Đã khóa',
  pending_activation: 'Chờ kích hoạt',
};

export const ROLE_OPTIONS: { value: UserRole; label: string }[] = (
  Object.entries(ROLE_LABELS) as [UserRole, string][]
).map(([value, label]) => ({ value, label }));

/** Departments offered in the account dialogs (synthetic names for the UI milestone). */
export const DEPARTMENT_OPTIONS: string[] = [
  'Khoa Cấp cứu & Triage',
  'Khoa Nội tổng quát',
  'Khoa Ngoại tổng quát',
  'Khoa Cận lâm sàng',
  'Khoa Khám bệnh',
  'Nhà thuốc Bệnh viện',
  'Phòng Công nghệ Thông tin',
];

export type ProvisioningFieldKey =
  | 'username'
  | 'email'
  | 'phone'
  | 'identityNumber'
  | 'department';

/**
 * Role-specific rules for the create-account dialog.
 * `creatable: false` records a documented business gap instead of hiding the role,
 * so the administrator can see why an account cannot be issued here.
 */
export const ROLE_PROVISIONING: Record<
  UserRole,
  {
    fields: ProvisioningFieldKey[];
    identifierLabel: string;
    identifierPreview: string;
    creatable: boolean;
    notice: string;
  }
> = {
  physician: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Bác sĩ cần khoa công tác để thấy hồ sơ bệnh nhân đúng phạm vi.',
  },
  nurse: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Điều dưỡng ghi sinh hiệu theo giường được phân công trong khoa.',
  },
  paraclinical_tech: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Kỹ thuật viên xử phiếu chỉ định cận lâm sàng của khoa xét nghiệm / chẩn đoán hình ảnh.',
  },
  receptionist: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Nhân viên tiếp đón tạo hồ sơ bệnh nhân và xếp hàng đợi khám.',
  },
  patient: {
    fields: ['phone', 'identityNumber'],
    identifierLabel: 'Mã bệnh nhân (hệ thống sinh)',
    identifierPreview: 'BN-26-00XX',
    creatable: true,
    notice:
      'Tài khoản bệnh nhân lấy mã định danh làm tên đăng nhập. Liên kết kích hoạt qua email chỉ được gửi khi bệnh nhân đã có email trong hồ sơ.',
  },
  admin: {
    fields: ['username', 'email', 'phone', 'department'],
    identifierLabel: 'Mã quản trị (hệ thống sinh)',
    identifierPreview: 'ADM-00X',
    creatable: false,
    notice:
      'Quy trình nghiệp vụ hiện chưa cho phép một Quản trị viên cấp tài khoản cho Quản trị viên ngang hàng (chống leo quyền). Cần quyết định của nhóm trước khi làm màn hình này.',
  },
};

export const PROVISIONING_FIELD_LABELS: Record<ProvisioningFieldKey, string> = {
  username: 'Tên đăng nhập',
  email: 'Email',
  phone: 'Số điện thoại',
  identityNumber: 'CCCD / Định danh',
  department: 'Khoa / Phòng',
};
