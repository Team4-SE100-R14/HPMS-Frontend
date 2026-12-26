import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

const OVERLAY = {
  default: "z-[var(--z-modal)] bg-slate-900/55 backdrop-blur-[2px]",
  workstation: "z-[var(--z-auth-lock)] bg-slate-950/92 backdrop-blur-xl",
};

export interface ModalProps {
  children: ReactNode;
  titleId: string;
  descriptionId?: string;
  onClose: () => void;
  dismissible?: boolean;
  backdrop?: "default" | "workstation";
  widthClass?: string;
  overlayClass?: string;
  panelClass?: string;
}

/**
 * Dialog shell: portal, focus trap, Escape and body scroll lock.
 * `overlayClass` / `panelClass` replace the prototype skin wholesale so screens
 * signed off with different elevation/blur numbers keep them without a second
 * modal component.
 */
export function Modal({
  children,
  titleId,
  descriptionId,
  onClose,
  dismissible = true,
  backdrop = "default",
  widthClass = "max-w-2xl",
  overlayClass,
  panelClass,
}: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);

  useEffect(() => {
    closeRef.current = onClose;
    dismissibleRef.current = dismissible;
  });

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusable = () =>
      Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ) || [],
      );

    const initial =
      panel.current?.querySelector<HTMLElement>("[data-initial-focus]") ||
      focusable()[0];
    initial?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissibleRef.current) {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first) {
        event.preventDefault();
        return;
      }

      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !panel.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !panel.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  return createPortal(
    <div
      className={`animate-backdrop-fade fixed inset-0 flex items-center justify-center p-4 ${overlayClass ?? OVERLAY[backdrop]}`}
      role="presentation"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-modal="true"
        className={
          panelClass ??
          `animate-modal-in overscroll-contain max-h-full w-full ${widthClass} overflow-y-auto rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl`
        }
        role="dialog"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export const ModalShell = Modal;
export type ModalShellProps = ModalProps;
export default Modal;
