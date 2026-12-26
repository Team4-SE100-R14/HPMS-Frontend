import { useMemo, type ReactNode } from "react";
import { ToastStack } from "./Toast";
import { ToastContext, useToastEngine } from "./toastContext";

/**
 * Global toast host that stacks up to 3 toasts vertically and queues any
 * overflow in FIFO order, preventing overlap across roles and components.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { visible, enqueue, dismissById, dismissLatest, clearOwner } =
    useToastEngine();

  const contextValue = useMemo(
    () => ({
      enqueue,
      dismissById,
      dismissLatest,
      clearOwner,
    }),
    [enqueue, dismissById, dismissLatest, clearOwner],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastStack items={visible} onDismiss={dismissById} />
    </ToastContext.Provider>
  );
}
