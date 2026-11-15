import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  position?: TooltipPlacement;
  maxWidth?: string;
  delay?: number;
  className?: string;
}

interface ComputedPosition {
  top: number;
  left: number;
  placement: TooltipPlacement;
  arrowOffset: number;
}

const GAP = 10;
const VIEWPORT_PADDING = 8;
const ARROW_MARGIN = 12;

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function computePlacement(
  trigger: DOMRect,
  tip: DOMRect,
  preferred: TooltipPlacement,
): ComputedPosition {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let placement = preferred;

  if (preferred === "top") {
    const fitsTop = trigger.top - tip.height - GAP >= VIEWPORT_PADDING;
    const fitsBottom =
      trigger.bottom + tip.height + GAP <= vh - VIEWPORT_PADDING;
    if (!fitsTop && (fitsBottom || vh - trigger.bottom > trigger.top)) {
      placement = "bottom";
    }
  } else if (preferred === "bottom") {
    const fitsBottom =
      trigger.bottom + tip.height + GAP <= vh - VIEWPORT_PADDING;
    const fitsTop = trigger.top - tip.height - GAP >= VIEWPORT_PADDING;
    if (!fitsBottom && (fitsTop || trigger.top > vh - trigger.bottom)) {
      placement = "top";
    }
  } else if (preferred === "left") {
    const fitsLeft = trigger.left - tip.width - GAP >= VIEWPORT_PADDING;
    const fitsRight = trigger.right + tip.width + GAP <= vw - VIEWPORT_PADDING;
    if (!fitsLeft && (fitsRight || vw - trigger.right > trigger.left)) {
      placement = "right";
    }
  } else if (preferred === "right") {
    const fitsRight = trigger.right + tip.width + GAP <= vw - VIEWPORT_PADDING;
    const fitsLeft = trigger.left - tip.width - GAP >= VIEWPORT_PADDING;
    if (!fitsRight && (fitsLeft || trigger.left > vw - trigger.right)) {
      placement = "left";
    }
  }

  let top = 0;
  let left = 0;
  let arrowOffset = 0;

  if (placement === "top" || placement === "bottom") {
    const triggerCenterX = trigger.left + trigger.width / 2;
    const rawLeft = triggerCenterX - tip.width / 2;
    left = clamp(rawLeft, VIEWPORT_PADDING, vw - tip.width - VIEWPORT_PADDING);
    const rawTop =
      placement === "top"
        ? trigger.top - tip.height - GAP
        : trigger.bottom + GAP;
    top = clamp(rawTop, VIEWPORT_PADDING, vh - tip.height - VIEWPORT_PADDING);
    arrowOffset = clamp(
      triggerCenterX - left,
      ARROW_MARGIN,
      Math.max(ARROW_MARGIN, tip.width - ARROW_MARGIN),
    );
  } else {
    const triggerCenterY = trigger.top + trigger.height / 2;
    const rawTop = triggerCenterY - tip.height / 2;
    top = clamp(rawTop, VIEWPORT_PADDING, vh - tip.height - VIEWPORT_PADDING);
    const rawLeft =
      placement === "left"
        ? trigger.left - tip.width - GAP
        : trigger.right + GAP;
    left = clamp(rawLeft, VIEWPORT_PADDING, vw - tip.width - VIEWPORT_PADDING);
    arrowOffset = clamp(
      triggerCenterY - top,
      ARROW_MARGIN,
      Math.max(ARROW_MARGIN, tip.height - ARROW_MARGIN),
    );
  }

  return { top, left, placement, arrowOffset };
}

/**
 * Portaled tooltip that prevents ancestor overflow clipping and auto-flips or
 * clamps within viewport boundaries.
 */
export function Tooltip({
  content,
  children,
  position = "top",
  maxWidth = "max-w-xs",
  delay = 150,
  className = "",
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<ComputedPosition | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const show = useCallback(() => {
    clearTimer();
    if (!content) return;
    timeoutRef.current = window.setTimeout(() => {
      setVisible(true);
    }, delay);
  }, [clearTimer, content, delay]);

  const hide = useCallback(() => {
    clearTimer();
    setVisible(false);
    setCoords(null);
  }, [clearTimer]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tooltipRef.current;
    if (!triggerEl || !tipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    if (triggerRect.width === 0 && triggerRect.height === 0) {
      hide();
      return;
    }
    const tipRect = tipEl.getBoundingClientRect();
    setCoords(computePlacement(triggerRect, tipRect, position));
  }, [hide, position]);

  useEffect(() => clearTimer, [clearTimer]);

  useLayoutEffect(() => {
    if (!visible) return;
    updatePosition();
  }, [visible, content, position, updatePosition]);

  useEffect(() => {
    if (!visible) return;

    const handleReposition = () => updatePosition();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        hide();
      }
    };

    window.addEventListener("scroll", handleReposition, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", handleReposition, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("scroll", handleReposition, { capture: true });
      window.removeEventListener("resize", handleReposition);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [visible, hide, updatePosition]);

  if (!content) {
    return <>{children}</>;
  }

  const resolvedPlacement = coords?.placement ?? position;

  const arrowBaseClasses: Record<TooltipPlacement, string> = {
    top: "top-full -translate-x-1/2 border-t-slate-900 border-x-transparent border-b-transparent",
    bottom:
      "bottom-full -translate-x-1/2 border-b-slate-900 border-x-transparent border-t-transparent",
    left: "left-full -translate-y-1/2 border-l-slate-900 border-y-transparent border-r-transparent",
    right:
      "right-full -translate-y-1/2 border-r-slate-900 border-y-transparent border-l-transparent",
  };

  const arrowStyle =
    coords === null
      ? undefined
      : resolvedPlacement === "top" || resolvedPlacement === "bottom"
        ? { left: `${coords.arrowOffset}px` }
        : { top: `${coords.arrowOffset}px` };

  const portalContent =
    visible && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={
              coords
                ? { top: `${coords.top}px`, left: `${coords.left}px` }
                : { top: "-9999px", left: "-9999px", opacity: 0 }
            }
            className={`pointer-events-none fixed z-[var(--z-tooltip)] w-max ${maxWidth} max-w-[calc(100vw-16px)] rounded-[var(--radius-sm)] bg-slate-900 px-3 py-2 caption-meta whitespace-normal break-words text-slate-100 shadow-clinical-lg ${
              coords ? "animate-fade-in opacity-100" : "opacity-0"
            }`}
          >
            {content}
            <span
              aria-hidden="true"
              style={arrowStyle}
              className={`absolute h-0 w-0 border-4 ${arrowBaseClasses[resolvedPlacement]}`}
            />
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <span
        ref={triggerRef}
        aria-describedby={visible ? tooltipId : undefined}
        className={`inline-flex items-center ${className}`}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {children}
      </span>
      {portalContent}
    </>
  );
}

export default Tooltip;
