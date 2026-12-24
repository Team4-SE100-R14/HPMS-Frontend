import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck } from "@/components/ui/Icon";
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
}

export interface SessionSecurityControls {
  openAccountSecurity?: () => void;
  openStaffDirectory?: () => void;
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

export function SessionSecurityMenu({
  user,
  controls,
}: {
  user?: SessionMenuUser | null;
  controls?: SessionSecurityControls | null;
}) {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const activeUser = user ?? authUser;
  const staffUser = isInternalRole(activeUser?.role);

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

  const perform = (action?: () => void) => {
    setOpen(false);
    if (action) {
      action();
    }
  };

  const handleOpenAccountSecurity = () => {
    if (controls?.openAccountSecurity) {
      perform(controls.openAccountSecurity);
      return;
    }
    setOpen(false);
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
        aria-label="Bảo mật phiên"
        aria-expanded={open}
        aria-controls="session-security-menu"
        onClick={() => setOpen((value) => !value)}
        className="interactive-tactile label-ui flex cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-text-secondary hover:bg-subsurface"
      >
        <ShieldCheck
          aria-hidden="true"
          strokeWidth={1.75}
          className="h-4 w-4 text-brand-deep"
        />
        <span className="hidden lg:inline">Bảo mật phiên</span>
      </button>
      {open && (
        <div
          id="session-security-menu"
          className="animate-fade-in absolute right-0 top-full z-[var(--z-dropdown)] mt-2 w-72 overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated shadow-clinical-md"
        >
          <div className="border-b border-border-subtle bg-canvas px-4 py-3">
            <p className="label-ui text-text-primary">Bảo mật phiên</p>
            <p className="caption-meta mt-1 text-text-muted">{subtitle}</p>
          </div>
          <div className="p-1">
            {staffUser && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void workstationLockService
                    .lock()
                    .then((nextStatus) => notifyWorkstationLocked(nextStatus))
                    .catch(() => {});
                }}
                className="body-clinical w-full cursor-pointer rounded-lg px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-subsurface"
              >
                Khóa máy trạm tạm thời
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenAccountSecurity}
              className="body-clinical w-full cursor-pointer rounded-lg px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-subsurface"
            >
              Bảo mật tài khoản
            </button>
            {controls?.openStaffDirectory ? (
              <button
                type="button"
                onClick={() => perform(controls.openStaffDirectory)}
                className="body-clinical w-full cursor-pointer rounded-lg px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-subsurface"
              >
                Quản lý MFA nhân viên
              </button>
            ) : (
              activeUser?.role === "admin" && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate(PATHS.ADMIN.ACCOUNTS);
                  }}
                  className="body-clinical w-full cursor-pointer rounded-lg px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-subsurface"
                >
                  Quản trị tài khoản nhân viên
                </button>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SessionSecurityMenu;
