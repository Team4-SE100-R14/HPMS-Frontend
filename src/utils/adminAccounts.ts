import {
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Shield,
  Stethoscope,
} from "@/components/ui/Icon";
import type {
  AdminAccountStatus,
  CreatableStaffRole,
  StaffRole,
} from "@/types/account";
import type { Gender } from "@/types/auth";

export interface StaffRoleMeta {
  label: string;
  badgeClass: string;
  icon: typeof Stethoscope;
  defaultDepartmentCode: string;
  responsibilities: readonly string[];
}

export const STAFF_ROLE_META: Readonly<Record<StaffRole, StaffRoleMeta>> = {
  DOCTOR: {
    label: "Bác sĩ",
    badgeClass:
      "border-role-doctor-border bg-role-doctor-bg text-role-doctor",
    icon: Stethoscope,
    defaultDepartmentCode: "DEP_OUTPATIENT",
    responsibilities: [
      "Khám bệnh & chẩn đoán ICD-10",
      "Chỉ định xét nghiệm & chẩn đoán hình ảnh",
      "Kê đơn thuốc điện tử & ký số bệnh án",
    ],
  },
  NURSE: {
    label: "Điều dưỡng",
    badgeClass: "border-role-nurse-border bg-role-nurse-bg text-role-nurse",
    icon: HeartPulse,
    defaultDepartmentCode: "DEP_INPATIENT",
    responsibilities: [
      "Ghi nhận chỉ số sinh hiệu thời gian thực",
      "Ghi diễn biến bệnh án nội trú",
      "Điều phối & xếp giường bệnh",
    ],
  },
  PARACLINICAL_TECHNICIAN: {
    label: "KTV Cận lâm sàng",
    badgeClass:
      "border-role-paraclinical-border bg-role-paraclinical-bg text-role-paraclinical",
    icon: FlaskConical,
    defaultDepartmentCode: "DEP_LABORATORY",
    responsibilities: [
      "Tiếp nhận mẫu bệnh phẩm & yêu cầu CLS",
      "Nhập trị số định lượng & kết luận mô tả",
      "Đính kèm tệp kết quả PDF/ảnh/DICOM",
    ],
  },
  RECEPTIONIST: {
    label: "Tiếp đón",
    badgeClass:
      "border-role-receptionist-border bg-role-receptionist-bg text-role-receptionist",
    icon: ClipboardList,
    defaultDepartmentCode: "DEP_OUTPATIENT",
    responsibilities: [
      "Tiếp đón và phân luồng phòng khám",
      "Đăng ký & tra cứu thông tin bệnh nhân",
      "Điều phối hàng đợi & ưu tiên cấp cứu",
    ],
  },
  ADMIN: {
    label: "Quản trị viên",
    badgeClass: "border-role-admin-border bg-role-admin-bg text-role-admin",
    icon: Shield,
    defaultDepartmentCode: "",
    responsibilities: [
      "Quản trị tài khoản nhân viên và bệnh nhân",
      "Khóa/mở khóa, cấp lại mật khẩu tạm & đặt lại MFA",
      "Tra cứu nhật ký kiểm toán và báo cáo toàn viện",
    ],
  },
};

export const CREATABLE_STAFF_ROLE_OPTIONS: ReadonlyArray<{
  value: CreatableStaffRole;
  label: string;
}> = [
  { value: "DOCTOR", label: "Bác sĩ (DOCTOR)" },
  { value: "NURSE", label: "Điều dưỡng (NURSE)" },
  {
    value: "PARACLINICAL_TECHNICIAN",
    label: "KTV Cận lâm sàng (PARACLINICAL_TECHNICIAN)",
  },
  { value: "RECEPTIONIST", label: "Nhân viên Tiếp đón (RECEPTIONIST)" },
];

export const ALL_STAFF_ROLE_OPTIONS: ReadonlyArray<{
  value: StaffRole;
  label: string;
}> = [
  ...CREATABLE_STAFF_ROLE_OPTIONS,
  { value: "ADMIN", label: "Quản trị viên (ADMIN)" },
];

export const GENDER_LABELS: Readonly<Record<Gender, string>> = {
  MALE: "Nam",
  FEMALE: "Nữ",
  OTHER: "Khác",
};

export const ACCOUNT_STATUS_META: Readonly<
  Record<
    AdminAccountStatus,
    { label: string; badgeClass: string; dotClass: string }
  >
> = {
  ACTIVE: {
    label: "Đang hoạt động",
    badgeClass:
      "border-sptt-stable-border/50 bg-sptt-stable-bg text-sptt-stable",
    dotClass: "bg-sptt-stable-border",
  },
  LOCKED: {
    label: "Đã khóa",
    badgeClass: "border-sptt-red-border/50 bg-sptt-red-bg text-sptt-red",
    dotClass: "bg-sptt-red-border",
  },
  NO_ACCOUNT: {
    label: "Chưa có tài khoản",
    badgeClass: "border-border-strong bg-subsurface text-text-muted",
    dotClass: "bg-border-strong",
  },
};

export function formatAdminDateTime(iso: string | null | undefined): string {
  if (!iso) return "Chưa đăng nhập";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatAdminDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function isValidPhoneNumber(value: string): boolean {
  return /^0\d{9}$/.test(value.trim());
}

export function isValidCitizenId(value: string): boolean {
  return /^\d{12}$/.test(value.trim());
}

export function isPastIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  return value < `${yyyy}-${mm}-${dd}`;
}

