import { useEffect, useState, type ReactNode } from "react";
import Favicon from "@/components/ui/Favicon";
import NamedIcon, { type IconName } from "@/components/ui/NamedIcon";
import Tooltip from "@/components/ui/Tooltip";
import SessionSecurityMenu, {
  type SessionSecurityControls,
} from "./SessionSecurityMenu";

import type { AuthUser, UserRole } from "@/types/account";
export type { AuthUser, UserRole };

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
    label: "Quản trị",
    badge: "bg-role-admin-bg text-role-admin border-role-admin-border",
    icon: "shield-check",
    desc: "Quản lý tài khoản, xem báo cáo và nhật ký kiểm toán.",
  },
  Admin: {
    label: "Quản trị",
    badge: "bg-role-admin-bg text-role-admin border-role-admin-border",
    icon: "shield-check",
    desc: "Quản lý tài khoản, xem báo cáo và nhật ký kiểm toán.",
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
  NhanVienTiepDon: {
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
    desc: "Cổng Bệnh nhân: Xem hồ sơ sức khỏe, kết quả khám và cập nhật thông tin cá nhân.",
  },
  Patient: {
    label: "Bệnh nhân",
    badge: "bg-role-patient-bg text-role-patient border-role-patient-border",
    icon: "user-check",
    desc: "Cổng Bệnh nhân: Xem hồ sơ sức khỏe, kết quả khám và cập nhật thông tin cá nhân.",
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
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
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
        <Favicon size={32} className="shadow-clinical-xs" />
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

        {/* Unified user account & session security menu */}
        <div className="border-l border-border-subtle pl-2">
          <SessionSecurityMenu
            user={user}
            controls={securityControls}
            onLogout={onLogout}
          />
        </div>
      </div>
    </header>
  );
}

export default TopNav;
