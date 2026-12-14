import { useId, type ReactNode } from "react";
import Modal from "@/components/ui/Modal";
import { AlertCircle, Shield, ShieldCheck, X } from "@/components/ui/Icon";

// ---------------------------------------------------------------------------
// SecurityDialogHeader – standalone header bar (used by RecoveryCodesModals)
// ---------------------------------------------------------------------------
export function SecurityDialogHeader({
  title,
  titleId,
  onClose,
  disabled = false,
}: {
  title: string;
  titleId: string;
  onClose: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border-subtle px-6 py-5">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
        <ShieldCheck aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
      </div>
      <h2
        id={titleId}
        className="min-w-0 flex-1 pt-1 font-heading text-lg font-semibold text-text-primary"
      >
        {title}
      </h2>
      <button
        type="button"
        onClick={onClose}
        disabled={disabled}
        aria-label="Đóng hộp thoại"
        className="cursor-pointer rounded-md p-1.5 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <X aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SecurityAlert – inline alert banner (info / warning / danger)
// ---------------------------------------------------------------------------
const tones = {
  info: "border-cpoe-minor-border/40 bg-cpoe-minor-bg text-cpoe-minor",
  warning: "border-sptt-yellow-border/50 bg-sptt-yellow-bg text-sptt-yellow",
  danger: "border-cpoe-block-border bg-cpoe-block-bg text-cpoe-block",
};

export function SecurityAlert({
  children,
  tone = "info",
  id,
}: {
  children: ReactNode;
  tone?: keyof typeof tones;
  id?: string;
}) {
  return (
    <div
      id={id}
      role={tone === "danger" ? "alert" : undefined}
      className={`flex items-start gap-3 rounded-lg border p-4 text-sm leading-relaxed ${tones[tone]}`}
    >
      <AlertCircle
        aria-hidden="true"
        strokeWidth={1.75}
        className="mt-0.5 h-5 w-5 shrink-0"
      />
      <div>{children}</div>
    </div>
  );
}

const SIZES = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-4xl",
} as const;

const OVERLAY = {
  default: "z-[var(--z-modal)] bg-slate-950/40 backdrop-blur-[1px]",
  workstation: "z-[var(--z-auth-lock)] bg-slate-950/95 backdrop-blur-xl",
};

/**
 * Security content dialog: the shared portal/focus-trap shell with the header,
 * scroll body and footer layout the security screens were signed off with.
 */
export function SecurityDialog({
  title,
  description,
  children,
  footer,
  onClose,
  dismissible = true,
  size = "md",
  backdrop = "default",
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
  size?: keyof typeof SIZES;
  backdrop?: "default" | "workstation";
}) {
  const titleId = useId();
  const descriptionId = description ? `${titleId}-description` : undefined;

  return (
    <Modal
      titleId={titleId}
      descriptionId={descriptionId}
      onClose={onClose}
      dismissible={dismissible}
      overlayClass={OVERLAY[backdrop]}
      panelClass={`flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xl ${SIZES[size]}`}
    >
      <div className="flex items-start gap-3 border-b border-border-subtle px-6 py-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
          <Shield aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="heading-section text-text-primary">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 caption-meta text-text-muted">
              {description}
            </p>
          )}
        </div>
        {dismissible && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-md p-1.5 text-text-muted hover:bg-subsurface hover:text-text-secondary"
          >
            <X aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-5 p-6">{children}</div>
      </div>

      {footer && (
        <div className="border-t border-border-subtle bg-canvas px-6 py-4">
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {footer}
          </div>
        </div>
      )}
    </Modal>
  );
}
