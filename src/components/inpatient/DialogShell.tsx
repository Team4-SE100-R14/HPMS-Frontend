import type { ReactNode } from "react"
import Modal from "@/components/ui/Modal"
import NamedIcon from "@/components/ui/NamedIcon"

export default function DialogShell({
  id,
  title,
  eyebrow,
  onClose,
  dismissible = true,
  children,
  footer,
  wide = false,
}: {
  id: string
  title: string
  eyebrow?: string
  onClose: () => void
  dismissible?: boolean
  children: ReactNode
  footer: ReactNode
  wide?: boolean
}) {
  return (
    <Modal
      titleId={`${id}-title`}
      onClose={onClose}
      dismissible={dismissible}
      panelClass={`animate-modal-in overscroll-contain flex max-h-[90vh] w-full ${wide ? "max-w-3xl" : "max-w-xl"} flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl`}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-6 py-5">
        <div>
          {eyebrow && (
            <div className="mb-1 font-heading text-xs font-medium text-brand-deep">
              {eyebrow}
            </div>
          )}
          <h2
            id={`${id}-title`}
            className="font-heading text-lg font-bold text-text-primary"
          >
            {title}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Đóng"
          disabled={!dismissible}
          onClick={() => {
            if (dismissible) onClose()
          }}
          className="cursor-pointer rounded-lg p-2 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-45"
        >
          <NamedIcon name="close" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
      <div className="flex shrink-0 justify-end gap-3 border-t border-border-subtle bg-canvas px-6 py-4">
        {footer}
      </div>
    </Modal>
  )
}

export function ErrorBanner({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div
      role="alert"
      className="mb-5 flex items-start gap-3 rounded-xl border border-cpoe-block-border bg-cpoe-block-bg p-4 text-sm leading-6 text-cpoe-block"
    >
      <NamedIcon name="alert" className="mt-0.5 size-5 shrink-0" />
      <div>
        <strong className="block font-heading">{title}</strong>
        {children}
      </div>
    </div>
  )
}

