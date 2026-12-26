import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Lock, LogOut, ShieldCheck } from "@/components/ui/Icon";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import {
  notifyWorkstationLocked,
  workstationLockService,
} from "@/services/workstationLockService";
import { isInternalRole } from "@/utils/session";

export interface SessionMenuUser {
  id?: string;
  name?: string;
  role?: string;
  department?: string;
  avatar?: string;
}

export interface SessionSecurityControls {
  openAccountSecurity?: () => void;
}

const ROLE_SUBTITLE: Record<string, string> = {
  admin: "Phiên quản trị viên hệ thống",
  Admin: "Phiên quản trị viên hệ thống",
  physician: "Phiên làm việc Bác sĩ",
  BacSi: "Phiên làm việc Bác sĩ",
  nurse: "Phiên làm việc Điều dưỡng",
  DieuDuong: "Phiên làm việc Điều dưỡng",
  paraclinical_tech: "Phiên làm việc KTV Cận lâm sàng",
  KyThuatVienCLS: "Phiên làm việc KTV Cận lâm sàng",
  receptionist: "Phiên làm việc Tiếp đón",
  TiepDon: "Phiên làm việc Tiếp đón",
  patient: "Phiên truy cập của bệnh nhân",
  Patient: "Phiên truy cập của bệnh nhân",
};

function getInitials(name?: string): string {
  const trimmed = name?.trim();
  if (!trimmed) return "U";
  const parts = trimmed.split(/\s+/);
  return parts[parts.length - 1].charAt(0).toUpperCase();
}

export function SessionSecurityMenu({
  user,
  controls,
  onLogout,
  badgeLabel,
  avatarUrl,
}: {
  user?: SessionMenuUser | null;
  controls?: SessionSecurityControls | null;
  onLogout?: () => void;
  badgeLabel?: string;
  avatarUrl?: string | null;
}) {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const activeUser = user ?? authUser;
  const resolvedAvatarUrl = avatarUrl ?? activeUser?.avatar ?? null;
  const staffUser = isInternalRole(activeUser?.role);
  const displayName = activeUser?.name || "Tài khoản";

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const handleOpenAccountSecurity = () => {
    setOpen(false);
    if (controls?.openAccountSecurity) {
      controls.openAccountSecurity();
      return;
    }
    navigate(PATHS.ACCOUNT.SECURITY, {
      state: activeUser ? { role: activeUser.role } : undefined,
    });
  };

  const subtitle = activeUser?.role
    ? ROLE_SUBTITLE[activeUser.role] ||
      (staffUser
        ? "Phiên làm việc nội bộ bệnh viện"
        : "Phiên truy cập của bệnh nhân")
    : "Phiên truy cập của bệnh nhân";

  return (
    <div ref={container} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label="Tài khoản và bảo mật phiên"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="session-security-menu"
        onClick={() => setOpen((value) => !value)}
        className="interactive-tactile flex cursor-pointer items-center gap-2 rounded-xl border border-transparent px-2 py-1 text-left transition-colors hover:border-border-subtle hover:bg-subsurface"
      >
        {resolvedAvatarUrl && resolvedAvatarUrl !== failedAvatarUrl ? (
          <img
            src={resolvedAvatarUrl}
            alt={displayName}
            onError={() => setFailedAvatarUrl(resolvedAvatarUrl)}
            className="h-8 w-8 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div className="heading-card flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-surface text-brand-deep">
            {getInitials(displayName)}
          </div>
        )}
        <div className="hidden min-w-0 md:block">
          <div className="label-ui max-w-36 truncate leading-tight text-text-primary">
            {displayName}
          </div>
          {badgeLabel ? (
            <span className="caption-meta mt-0.5 inline-flex rounded-full bg-normal-bg px-1.5 py-0.2 font-medium text-normal">
              {badgeLabel}
            </span>
          ) : (
            activeUser?.department && (
              <div className="caption-meta max-w-36 truncate leading-tight text-text-muted">
                {activeUser.department}
              </div>
            )
          )}
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-text-muted transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div
          id="session-security-menu"
          role="menu"
          className="animate-fade-in absolute right-0 top-full z-[var(--z-dropdown)] mt-2 w-72 overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated shadow-clinical-md"
        >
          <div className="border-b border-border-subtle bg-canvas px-4 py-3">
            <p className="label-ui truncate text-text-primary">{displayName}</p>
            <p className="caption-meta mt-0.5 text-text-muted">{subtitle}</p>
          </div>
          <div className="space-y-0.5 p-1.5">
            {staffUser && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  void workstationLockService
                    .lock()
                    .then((nextStatus) => notifyWorkstationLocked(nextStatus))
                    .catch(() => {});
                }}
                className="body-clinical flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-text-secondary transition-colors hover:bg-subsurface hover:text-text-primary"
              >
                <Lock aria-hidden="true" className="h-4 w-4 text-text-muted" />
                <span>Khóa máy trạm tạm thời</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenAccountSecurity}
              className="body-clinical flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-text-secondary transition-colors hover:bg-subsurface hover:text-text-primary"
            >
              <ShieldCheck
                aria-hidden="true"
                className="h-4 w-4 text-brand-deep"
              />
              <span>Hồ sơ &amp; Bảo mật tài khoản</span>
            </button>
            {onLogout && (
              <div className="mt-1 border-t border-border-subtle pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  className="body-clinical flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-critical transition-colors hover:bg-critical-bg"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SessionSecurityMenu;
