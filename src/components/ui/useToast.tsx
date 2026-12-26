import { createElement, useCallback, useContext, useId } from "react";
import { ToastStack, type ToastTone } from "./Toast";
import {
  DEFAULT_TOAST_DURATION_MS,
  ToastContext,
  useToastEngine,
} from "./toastContext";

export function useToast(timeoutMs = DEFAULT_TOAST_DURATION_MS) {
  const globalToast = useContext(ToastContext);
  const {
    visible: localVisible,
    enqueue: localEnqueue,
    dismissById: localDismissById,
    dismissLatest: localDismissLatest,
    clearOwner: localClearOwner,
  } = useToastEngine();
  const ownerId = useId();

  const enqueueFn = globalToast ? globalToast.enqueue : localEnqueue;
  const dismissByIdFn = globalToast
    ? globalToast.dismissById
    : localDismissById;
  const dismissLatestFn = globalToast
    ? globalToast.dismissLatest
    : localDismissLatest;
  const clearOwnerFn = globalToast ? globalToast.clearOwner : localClearOwner;

  const show = useCallback(
    (message: string, tone: ToastTone = "success") =>
      enqueueFn(ownerId, message, tone, timeoutMs),
    [enqueueFn, ownerId, timeoutMs],
  );

  const dismiss = useCallback(
    (id?: number) => {
      if (typeof id === "number") {
        dismissByIdFn(id);
      } else {
        dismissLatestFn(ownerId);
      }
    },
    [dismissByIdFn, dismissLatestFn, ownerId],
  );

  const clear = useCallback(() => {
    clearOwnerFn(ownerId);
  }, [clearOwnerFn, ownerId]);

  const node = globalToast
    ? null
    : createElement(ToastStack, {
        items: localVisible,
        onDismiss: localDismissById,
      });

  return { show, dismiss, clear, node };
}
