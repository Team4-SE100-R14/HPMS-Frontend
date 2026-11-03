import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

type ModalProps = {
  title: string;
  description?: string;
  children: ReactNode;
  footer: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
  backdrop?: "default" | "workstation";
};

export function Modal({
  title,
  description,
  children,
  footer,
  onClose,
  dismissible = true,
  backdrop = "default",
}: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(event) => {
        if (!dismissible || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
      className={`fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-border-subtle bg-surface p-0 text-text-primary shadow-clinical-xl ${backdrop === "workstation" ? "backdrop:bg-slate-950/95 backdrop:backdrop-blur-xl" : "backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm"}`}
    >
      <header className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-5">
        <div>
          <h2 id={titleId} className="font-heading text-xl font-semibold">
            {title}
          </h2>
          {description && (
            <p
              id={descriptionId}
              className="mt-2 text-sm leading-relaxed text-text-muted"
            >
              {description}
            </p>
          )}
        </div>
        {dismissible && (
          <button
            type="button"
            aria-label="Đóng hộp thoại"
            onClick={onClose}
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-subsurface focus-visible:outline-2 focus-visible:outline-brand-deep"
          >
            <Icon name="close" />
          </button>
        )}
      </header>
      <div className="space-y-5 p-6">{children}</div>
      <footer className="flex flex-col-reverse gap-3 border-t border-border-subtle bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
        {footer}
      </footer>
    </dialog>,
    document.body,
  );
}
