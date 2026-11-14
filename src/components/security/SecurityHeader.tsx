import { Link } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { Hospital } from "@/components/ui/Icon";
import type { SecurityProfile } from "@/types/security";

export function SecurityHeader({ profile }: { profile: SecurityProfile }) {
  return (
    <header className="border-b border-border-subtle bg-surface">
      <div className="mx-auto flex min-h-20 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <Link
          to={PATHS.ACCOUNT.SECURITY}
          aria-label="HPMS — Bảo mật tài khoản"
          className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-brand-deep"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-deep text-white">
            <Hospital
              aria-hidden="true"
              strokeWidth={1.8}
              className="h-7 w-7"
            />
          </span>
          <span>
            <span className="block font-heading text-xl font-bold tracking-tight text-brand-dark">
              HPMS<span className="text-brand-deep">.</span>
            </span>
            <span className="hidden text-[11px] text-text-muted sm:block">
              Quản lý & theo dõi sức khỏe
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-text-primary">
              {profile.displayName}
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              {profile.department}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-brand-deep/20 bg-brand-surface text-sm font-bold text-brand-deep"
          >
            {profile.initials}
          </span>
        </div>
      </div>
    </header>
  );
}
