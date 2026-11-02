import type { ManagedAccount } from '@/types/account';

/**
 * Hardcoded display data for the UI milestone.
 * Every record is synthetic (no real PHI/PII) and will be replaced by
 * `src/services/` calls once the backend is integrated.
 */
export const DEMO_ACCOUNTS: ManagedAccount[] = [
  {
    id: 'AD-001',
    username: 'admin',
    fullName: 'Phan Huỳnh Hưng',
    email: 'hung.phan@hpms.med.vn',
    phone: '0901 234 561',
    role: 'admin',
    department: 'Phòng Công nghệ Thông tin',
    status: 'active',
    totpStatus: 'enrolled',
    recoveryCodesLeft: 6,
    lastLoginAt: '02/11/2026 07:12',
    isCurrentUser: true,
  },
  {
    id: 'NV-26-004',
    username: 'dat.nguyen',
    fullName: 'Trần Minh Khoa',
    email: 'khoa.tran@hpms.med.vn',
    phone: '0902 345 612',
    role: 'physician',
    department: 'Khoa Cấp cứu & Triage',
    status: 'active',
    totpStatus: 'enrolled',
    recoveryCodesLeft: 8,
    lastLoginAt: '02/11/2026 06:48',
  },
  {
    id: 'NV-26-012',
    username: 'mai.le',
    fullName: 'Phạm Thị Lan',
    email: 'lan.pham@hpms.med.vn',
    phone: '0903 456 123',
    role: 'nurse',
    department: 'Khoa Nội tổng quát',
    status: 'active',
    totpStatus: 'enrolled',
    recoveryCodesLeft: 7,
    lastLoginAt: '01/11/2026 21:05',
  },
  {
    id: 'NV-26-025',
    username: 'tuan.cls',
    fullName: 'Lê Quang Minh',
    email: 'minh.le@hpms.med.vn',
    phone: '0904 561 234',
    role: 'paraclinical_tech',
    department: 'Khoa Cận lâm sàng',
    status: 'active',
    totpStatus: 'enrolled',
    recoveryCodesLeft: 8,
    lastLoginAt: '02/11/2026 08:20',
  },
  {
    id: 'NV-26-030',
    username: 'lan.tiepdon',
    fullName: 'Nguyễn Thị Lan Anh',
    email: 'lananh.nguyen@hpms.med.vn',
    phone: '0905 123 456',
    role: 'receptionist',
    department: 'Khoa Khám bệnh',
    status: 'active',
    totpStatus: 'not_enrolled',
    recoveryCodesLeft: 0,
    lastLoginAt: '31/10/2026 17:02',
  },
  {
    id: 'NV-26-041',
    username: 'thanh.vu',
    fullName: 'Vũ Công Thành',
    email: 'thanh.vu@hpms.med.vn',
    phone: '0906 456 123',
    role: 'physician',
    department: 'Khoa Ngoại tổng quát',
    status: 'locked',
    totpStatus: 'enrolled',
    recoveryCodesLeft: 5,
    lastLoginAt: '02/11/2026 05:33',
    lockedUntilLabel: '07:24',
  },
  {
    id: 'NV-26-052',
    username: 'ha.dang',
    fullName: 'Đặng Thu Hà',
    email: 'thuha.dang@hpms.med.vn',
    phone: '0907 612 345',
    role: 'paraclinical_tech',
    department: 'Nhà thuốc Bệnh viện',
    status: 'pending_activation',
    totpStatus: 'not_enrolled',
    recoveryCodesLeft: 0,
    lastLoginAt: '—',
  },
  {
    id: 'BN-26-0089',
    username: 'bn-26-0089',
    fullName: 'Nguyễn Văn An',
    email: 'an.nguyen@example.test',
    phone: '0908 345 612',
    role: 'patient',
    department: 'Ngoại trú',
    status: 'active',
    totpStatus: 'enrolled',
    recoveryCodesLeft: 8,
    lastLoginAt: '02/11/2026 09:01',
  },
];

/** Single synthetic password for every demo account; never a real credential. */
export const DEMO_LOGIN_PASSWORD = 'Hpms@Demo01';

/** Accounts offered as one-click role shortcuts on the login screen. */
export const DEMO_ROLE_SHORTCUTS: ManagedAccount[] = (
  ['admin', 'physician', 'nurse', 'paraclinical_tech', 'receptionist', 'patient'] as const
).flatMap((role) => DEMO_ACCOUNTS.filter((account) => account.role === role).slice(0, 1));

/** Accounts used by the two-factor screens so the mockups show a realistic identity. */
export const DEMO_FIRST_LOGIN_ACCOUNT = DEMO_ACCOUNTS.find(
  (account) => account.role === 'receptionist',
) as ManagedAccount;

export const DEMO_TOTP_ENROLLED_ACCOUNT = DEMO_ACCOUNTS.find(
  (account) => account.role === 'physician',
) as ManagedAccount;

/** Resolves the display record for a typed identifier (username or patient/staff code). */
export function findDemoAccount(identifier: string): ManagedAccount | undefined {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return undefined;
  return DEMO_ACCOUNTS.find(
    (account) => account.username.toLowerCase() === normalized || account.id.toLowerCase() === normalized,
  );
}
