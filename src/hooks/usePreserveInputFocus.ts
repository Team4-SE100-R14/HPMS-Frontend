import { useCallback, useRef, type FocusEvent, type MouseEvent } from "react";

function isTextInputElement(
  target: EventTarget | null,
): target is HTMLInputElement | HTMLTextAreaElement {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return false;
  }
  if (target.tagName === "TEXTAREA") return true;
  if (target.tagName !== "INPUT") return false;
  const type = (target as HTMLInputElement).type;
  return (
    type !== "checkbox" &&
    type !== "radio" &&
    type !== "button" &&
    type !== "submit" &&
    type !== "reset" &&
    type !== "file"
  );
}

/**
 * Keeps keyboard focus inside the last-focused text input across form submits
 * and submit-button clicks (so pressing Enter or clicking "Tra cứu" / "Tìm kiếm"
 * never steals the cursor away from the input).
 */
export function usePreserveInputFocus() {
  const lastFocusedRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(
    null,
  );

  const onFocusCapture = useCallback((event: FocusEvent<HTMLElement>) => {
    if (isTextInputElement(event.target)) {
      lastFocusedRef.current = event.target;
    }
  }, []);

  const preserveOnMouseDown = useCallback((event: MouseEvent<HTMLElement>) => {
    const active =
      typeof document !== "undefined" ? document.activeElement : null;
    if (isTextInputElement(active)) {
      lastFocusedRef.current = active;
      // Prevent clicking the submit button from blurring the active textbox.
      event.preventDefault();
    }
  }, []);

  const restoreFocus = useCallback(() => {
    const target = lastFocusedRef.current;
    if (!target) return;
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      if (target.isConnected && !target.disabled) {
        target.focus({ preventScroll: true });
      }
    });
  }, []);

  return {
    onFocusCapture,
    preserveOnMouseDown,
    restoreFocus,
  };
}

export default usePreserveInputFocus;
