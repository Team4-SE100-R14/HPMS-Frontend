import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "@/components/ui/Icon";

export interface RowActionMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
  tone?: "default" | "danger";
}

export interface RowActionMenuProps {
  ariaLabel: string;
  items: RowActionMenuItem[];
  disabled?: boolean;
}

export function RowActionMenu({
  ariaLabel,
  items,
  disabled = false,
}: RowActionMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null,
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = menuRef.current?.offsetWidth || 224;
    const menuHeight = menuRef.current?.offsetHeight || items.length * 38 + 12;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const spaceBelow = viewportH - rect.bottom;
    const top =
      spaceBelow < menuHeight + 12 && rect.top > menuHeight + 12
        ? Math.max(8, rect.top - menuHeight - 6)
        : Math.min(viewportH - menuHeight - 8, rect.bottom + 6);
    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, viewportW - menuWidth - 8),
    );
    setCoords({ top, left });
  }, [items.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onResize = () => setOpen(false);

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const menuNode =
    open && typeof document !== "undefined" && document.body
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={ariaLabel}
            onClick={(event) => event.stopPropagation()}
            style={
              coords
                ? { top: `${coords.top}px`, left: `${coords.left}px` }
                : { visibility: "hidden", top: 0, left: 0 }
            }
            className="fixed z-[var(--z-popover,60)] min-w-52 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-clinical-lg"
          >
            {items.map((item) => {
              const isDanger = item.tone === "danger";
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.disabled ? item.disabledReason : undefined}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    isDanger
                      ? "text-critical hover:bg-critical-bg"
                      : "text-text-primary hover:bg-subsurface"
                  }`}
                >
                  {item.icon && (
                    <span
                      aria-hidden="true"
                      className={`shrink-0 ${
                        isDanger ? "text-critical" : "text-text-secondary"
                      }`}
                    >
                      {item.icon}
                    </span>
                  )}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="inline-flex justify-end">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="interactive-tactile flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary shadow-clinical-xs transition-colors hover:border-brand-primary hover:bg-brand-surface hover:text-brand-deep disabled:cursor-not-allowed disabled:opacity-45"
      >
        <MoreVertical aria-hidden="true" className="h-4 w-4" />
      </button>
      {menuNode}
    </div>
  );
}

export default RowActionMenu;
