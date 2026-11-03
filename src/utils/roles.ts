import type { AccountStatus } from '@/types/account';
import type { VietnameseRole } from '@/types/auth';

/**
 * Role keys follow `VietnameseRole` from `src/types/auth.ts`, the same vocabulary
 * `ProtectedRoute allowedRoles` uses, so guards and screens cannot drift apart.
 */
export const ROLE_LABELS: Record<VietnameseRole, string> = {
  Admin: 'Quản trị viên',
  BacSi: 'Bác sĩ',
  DieuDuong: 'Điều dưỡng',
  KyThuatVienCLS: 'KTV Cận lâm sàng',
  NhanVienTiepDon: 'Nhân viên tiếp đón',
  Patient: 'Bệnh nhân',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Đang hoạt động',
  locked: 'Đã khóa',
  pending_activation: 'Chờ đăng nhập lần đầu',
};

export const ROLE_OPTIONS: { value: VietnameseRole; label: string }[] = (
  Object.entries(ROLE_LABELS) as [VietnameseRole, string][]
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
  VietnameseRole,
  {
    fields: ProvisioningFieldKey[];
    identifierLabel: string;
    identifierPreview: string;
    creatable: boolean;
    notice: string;
  }
> = {
  BacSi: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Bác sĩ cần khoa công tác để thấy hồ sơ bệnh nhân đúng phạm vi.',
  },
  DieuDuong: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Điều dưỡng ghi sinh hiệu theo giường được phân công trong khoa.',
  },
  KyThuatVienCLS: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Kỹ thuật viên xử phiếu chỉ định cận lâm sàng của khoa xét nghiệm / chẩn đoán hình ảnh.',
  },
  NhanVienTiepDon: {
    fields: ['username', 'email', 'phone', 'identityNumber', 'department'],
    identifierLabel: 'Mã nhân viên (hệ thống sinh)',
    identifierPreview: 'NV-26-00XX',
    creatable: true,
    notice: 'Nhân viên tiếp đón tạo hồ sơ bệnh nhân và xếp hàng đợi khám.',
  },
  Patient: {
    fields: ['phone', 'identityNumber'],
    identifierLabel: 'Mã bệnh nhân (hệ thống sinh)',
    identifierPreview: 'BN-26-00XX',
    creatable: true,
    notice:
      'Tài khoản bệnh nhân lấy mã định danh làm tên đăng nhập. Lưu ý: tài liệu mới chỉ mô tả Tiếp đón tạo hồ sơ sức khỏe, chưa quy định ai cấp tài khoản đăng nhập cho bệnh nhân.',
  },
  Admin: {
    fields: ['username', 'email', 'phone', 'department'],
    identifierLabel: 'Mã quản trị (hệ thống sinh)',
    identifierPreview: 'ADM-00X',
    creatable: false,
    notice:
      'Một Quản trị viên không được cấp tài khoản cho Quản trị viên ngang hàng (chống leo thang đặc quyền). Ngoài ra chưa có định dạng mã quản trị và chưa có quy trình tạo Admin đầu tiên — cần chốt với nhóm.',
  },
};

export const PROVISIONING_FIELD_LABELS: Record<ProvisioningFieldKey, string> = {
  username: 'Tên đăng nhập',
  email: 'Email',
  phone: 'Số điện thoại',
  identityNumber: 'CCCD / Định danh',
  department: 'Khoa / Phòng',
};
