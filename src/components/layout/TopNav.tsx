import type { ReactNode } from "react";
import { HeartPulse, LogOut } from "@/components/ui/Icon";
import NamedIcon, { type IconName } from "@/components/ui/NamedIcon";
import Tooltip from "@/components/ui/Tooltip";
import SessionSecurityMenu, {
  type SessionSecurityControls,
} from "./SessionSecurityMenu";

export type UserRole =
  | "admin"
  | "physician"
  | "nurse"
  | "paraclinical_tech"
  | "receptionist"
  | "patient"
  | "Admin"
  | "BacSi"
  | "DieuDuong"
  | "KyThuatVienCLS"
  | "TiepDon"
  | "Patient";

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  department?: string;
  avatar?: string;
}

export interface TopNavProps {
  user: AuthUser;
  onLogout: () => void;
  title?: string;
  actions?: ReactNode;
  securityControls?: SessionSecurityControls | null;
}

const ROLE_META: Record<
  string,
  { label: string; badge: string; icon: IconName; desc: string }
> = {
  admin: {
    label: "Quản trị BV",
    badge: "bg-role-admin-bg text-role-admin border-role-admin-border",
    icon: "shield-check",
    desc: "Vai trò Quản trị: Quản lý người dùng, phân ca trực, theo dõi công suất và nhật ký kiểm toán.",
  },
  Admin: {
    label: "Quản trị BV",
    badge: "bg-role-admin-bg text-role-admin border-role-admin-border",
    icon: "shield-check",
    desc: "Vai trò Quản trị: Quản lý người dùng, phân ca trực, theo dõi công suất và nhật ký kiểm toán.",
  },
  physician: {
    label: "Bác sĩ",
    badge: "bg-role-doctor-bg text-role-doctor border-role-doctor-border",
    icon: "stethoscope",
    desc: "Vai trò Bác sĩ: Khám bệnh, chẩn đoán ICD-10, ra y lệnh CLS và kê đơn thuốc.",
  },
  BacSi: {
    label: "Bác sĩ",
    badge: "bg-role-doctor-bg text-role-doctor border-role-doctor-border",
    icon: "stethoscope",
    desc: "Vai trò Bác sĩ: Khám bệnh, chẩn đoán ICD-10, ra y lệnh CLS và kê đơn thuốc.",
  },
  nurse: {
    label: "Điều dưỡng",
    badge: "bg-role-nurse-bg text-role-nurse border-role-nurse-border",
    icon: "heart-pulse",
    desc: "Vai trò Điều dưỡng: Nhập và theo dõi sinh hiệu tại giường, quản lý giường bệnh.",
  },
  DieuDuong: {
    label: "Điều dưỡng",
    badge: "bg-role-nurse-bg text-role-nurse border-role-nurse-border",
    icon: "heart-pulse",
    desc: "Vai trò Điều dưỡng: Nhập và theo dõi sinh hiệu tại giường, quản lý giường bệnh.",
  },
  paraclinical_tech: {
    label: "KTV Cận lâm sàng",
    badge:
      "bg-role-paraclinical-bg text-role-paraclinical border-role-paraclinical-border",
    icon: "flask",
    desc: "Vai trò KTV: Tiếp nhận mẫu, phân tích xét nghiệm, tải ảnh chẩn đoán và trả kết quả.",
  },
  KyThuatVienCLS: {
    label: "KTV Cận lâm sàng",
    badge:
      "bg-role-paraclinical-bg text-role-paraclinical border-role-paraclinical-border",
    icon: "flask",
    desc: "Vai trò KTV: Tiếp nhận mẫu, phân tích xét nghiệm, tải ảnh chẩn đoán và trả kết quả.",
  },
  receptionist: {
    label: "Tiếp đón",
    badge:
      "bg-role-receptionist-bg text-role-receptionist border-role-receptionist-border",
    icon: "id-card",
    desc: "Vai trò Tiếp đón: Tiếp nhận bệnh nhân, phân loại ưu tiên cấp cứu và điều phối hàng đợi.",
  },
  TiepDon: {
    label: "Tiếp đón",
    badge:
      "bg-role-receptionist-bg text-role-receptionist border-role-receptionist-border",
    icon: "id-card",
    desc: "Vai trò Tiếp đón: Tiếp nhận bệnh nhân, phân loại ưu tiên cấp cứu và điều phối hàng đợi.",
  },
  patient: {
    label: "Bệnh nhân",
    badge: "bg-role-patient-bg text-role-patient border-role-patient-border",
    icon: "user-check",
    desc: "Cổng Bệnh nhân: Xem hồ sơ sức khỏe cá nhân và lịch sử khám (Chỉ đọc).",
  },
  Patient: {
    label: "Bệnh nhân",
    badge: "bg-role-patient-bg text-role-patient border-role-patient-border",
    icon: "user-check",
    desc: "Cổng Bệnh nhân: Xem hồ sơ sức khỏe cá nhân và lịch sử khám (Chỉ đọc).",
  },
};

export function TopNav({
  user,
  onLogout,
  title,
  actions,
  securityControls,
}: TopNavProps) {
  const meta = ROLE_META[user.role] ?? ROLE_META.paraclinical_tech;
  const now = new Date();
  const timeStr = now.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateStr = now.toLocaleDateString("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <header className="sticky top-0 z-[var(--z-nav)] flex h-14 flex-shrink-0 items-center gap-4 border-b border-border-subtle bg-surface px-4">
      {/* Logo */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-brand-deep text-surface shadow-clinical-xs">
          <HeartPulse
            aria-hidden="true"
            strokeWidth={2}
            className="h-4 w-4 text-surface"
          />
        </div>
        <span className="heading-card font-bold tracking-tight text-text-primary">
          HPMS
        </span>
        {title && (
          <>
            <span className="mx-0.5 text-border-strong">/</span>
            <span className="heading-card hidden truncate font-medium text-text-secondary sm:block">
              {title}
            </span>
          </>
        )}
      </div>

      {/* Center actions */}
      {actions && (
        <div className="flex flex-1 items-center gap-2">{actions}</div>
      )}
      {!actions && <div className="flex-1" />}

      {/* Right side */}
      <div className="flex flex-shrink-0 items-center gap-3">
        <SessionSecurityMenu user={user} controls={securityControls} />
        {/* Clock */}
        <div className="hidden text-right md:block">
          <div className="mono-data text-xs font-semibold text-text-secondary">
            {timeStr}
          </div>
          <div className="caption-meta text-text-muted">{dateStr}</div>
        </div>

        {/* Role badge */}
        <Tooltip content={meta.desc} position="bottom">
          <span
            className={`label-ui hidden cursor-help items-center gap-1.5 rounded-full border px-2.5 py-1 sm:inline-flex ${meta.badge}`}
          >
            <NamedIcon name={meta.icon} className="size-3.5" />
            {meta.label}
          </span>
        </Tooltip>

        {/* User avatar */}
        <div className="flex items-center gap-2 border-l border-border-subtle pl-3">
          <div className="heading-card flex h-8 w-8 items-center justify-center rounded-full bg-brand-surface text-brand-deep">
            {user.name.split(" ").pop()?.charAt(0).toUpperCase()}
          </div>
          <div className="hidden md:block">
            <div className="label-ui leading-tight text-text-primary">
              {user.name}
            </div>
            {user.department && (
              <div className="caption-meta max-w-36 truncate leading-tight text-text-muted">
                {user.department}
              </div>
            )}
          </div>
          <Tooltip content="Đăng xuất" position="bottom">
            <button
              type="button"
              onClick={onLogout}
              aria-label="Đăng xuất"
              className="interactive-tactile ml-1 cursor-pointer rounded-md p-1.5 text-text-muted hover:bg-subsurface hover:text-text-primary"
            >
              <LogOut
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}

export default TopNav;
