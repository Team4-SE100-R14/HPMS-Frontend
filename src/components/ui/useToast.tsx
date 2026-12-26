import { useCallback, useEffect, useRef, useState } from "react";
import { Toast, type ToastTone } from "./Toast";

/** Total display duration (including fade-out) for all UI toasts across roles. */
export const DEFAULT_TOAST_DURATION_MS = 6000;
/** Smooth fade-out transition duration matching `.animate-toast-out` in `index.css`. */
export const TOAST_FADE_OUT_MS = 500;

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
  closing: boolean;
}

export function useToast(timeoutMs = DEFAULT_TOAST_DURATION_MS) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const seqRef = useRef(0);

  const show = useCallback(
    (message: string, tone: ToastTone = "success") => {
      const trimmed = message.trim();
      if (!trimmed) return;
      seqRef.current += 1;
      setToast({
        id: seqRef.current,
        message: trimmed,
        tone,
        closing: false,
      });
    },
    [],
  );

  const dismiss = useCallback(() => {
    setToast((prev) => (prev ? { ...prev, closing: true } : null));
  }, []);

  const clear = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    if (toast.closing) {
      const removeTimer = window.setTimeout(
        () => setToast((prev) => (prev?.id === toast.id ? null : prev)),
        TOAST_FADE_OUT_MS,
      );
      return () => window.clearTimeout(removeTimer);
    }

    const fadeDelay = Math.max(0, timeoutMs - TOAST_FADE_OUT_MS);
    const fadeTimer = window.setTimeout(
      () =>
        setToast((prev) =>
          prev?.id === toast.id ? { ...prev, closing: true } : prev,
        ),
      fadeDelay,
    );
    return () => window.clearTimeout(fadeTimer);
  }, [toast, timeoutMs]);

  const node = toast ? (
    <Toast
      key={toast.id}
      message={toast.message}
      tone={toast.tone}
      closing={toast.closing}
      onClose={dismiss}
    />
  ) : null;

  return { show, dismiss, clear, node };
}
