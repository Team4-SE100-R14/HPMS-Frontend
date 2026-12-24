import type { WorkstationLockStatusResponse } from "@/types/auth";

type LockEventListener = (
  locked: boolean,
  status?: WorkstationLockStatusResponse,
) => void;
const lockListeners = new Set<LockEventListener>();

/**
 * Subscribe to workstation lock/unlock events raised by HTTP 423 (`AUTH_014`)
 * responses or explicit lock/unlock actions.
 */
export function subscribeWorkstationLock(
  listener: LockEventListener,
): () => void {
  lockListeners.add(listener);
  return () => {
    lockListeners.delete(listener);
  };
}

export function notifyWorkstationLocked(
  status?: WorkstationLockStatusResponse,
): void {
  lockListeners.forEach((listener) => listener(true, status));
}

export function notifyWorkstationUnlocked(): void {
  lockListeners.forEach((listener) => listener(false));
}

type ReconnectListener = () => void;
const reconnectListeners = new Set<ReconnectListener>();

/**
 * Subscribe to reconnect SSE streams after a workstation unlock.
 */
export function subscribeWorkstationUnlockReconnect(
  listener: ReconnectListener,
): () => void {
  reconnectListeners.add(listener);
  return () => {
    reconnectListeners.delete(listener);
  };
}

export function notifyWorkstationUnlockReconnect(): void {
  reconnectListeners.forEach((listener) => listener());
}
