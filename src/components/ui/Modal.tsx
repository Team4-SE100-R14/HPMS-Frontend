import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
} as const;

type ModalProps = {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  /** Set to false for steps the user must not abandon (e.g. first-login MFA enrollment). */
  dismissible?: boolean;
  size?: keyof typeof SIZES;
  backdrop?: 'default' | 'workstation';
};

/** Dialog shell with a labelled heading, focus trap and Escape handling. */
export function Modal({ title, description, children, footer, onClose, dismissible = true, size = 'md', backdrop = 'default' }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = () =>
      Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]',
        ) ?? [],
      );

    const initial = panel.current?.querySelector<HTMLElement>('[data-initial-focus]') ?? focusable()[0];
    initial?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first) {
        event.preventDefault();
        return;
      }
      const inside = panel.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [dismissible]);

  return createPortal(
    <div
      role="presentation"
      className={`fixed inset-0 flex items-center justify-center p-4 ${backdrop === 'workstation' ? 'z-[var(--z-auth-lock)] bg-slate-950/95 backdrop-blur-xl' : 'z-[var(--z-modal)] bg-slate-950/40 backdrop-blur-[1px]'}`}
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xl ${SIZES[size]}`}
      >
        <div className="flex items-start gap-3 border-b border-border-subtle px-6 py-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
            <Icon name="shield" className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="heading-section text-text-primary">
              {title}
            </h2>
            {description && <p className="mt-1 caption-meta text-text-muted">{description}</p>}
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại"
              className="rounded-md p-1.5 text-text-muted hover:bg-subsurface hover:text-text-secondary"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

        {footer && <div className="border-t border-border-subtle bg-canvas px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export default Modal;
