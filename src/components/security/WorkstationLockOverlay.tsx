import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import { Lock } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import PasswordInput from "@/components/ui/PasswordInput";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, getErrorMessage, isAbortError } from "@/services/apiError";
import { authService } from "@/services/authService";
import { clearSession } from "@/services/tokenStore";
import {
  notifyWorkstationUnlocked,
  notifyWorkstationUnlockReconnect,
  shouldOmitAuthForWorkstationCall,
  subscribeWorkstationLock,
  workstationLockService,
} from "@/services/workstationLockService";
import type { WorkstationLockStatusResponse } from "@/types/auth";
import { isInternalRole } from "@/utils/session";

const DEFAULT_ADMIN_IDLE_SECONDS = 10 * 60;
const DEFAULT_STAFF_IDLE_SECONDS = 15 * 60;

/**
 * Global workstation lock overlay (UC-AUTH-04B).
 * Mounts beside `children` inside `AuthProvider` so locking never unmounts
 * underlying clinical forms or discards unsaved drafts.
 */
export default function WorkstationLockOverlay() {
  const titleId = useId();
  const { isAuthenticated, user, completeAuthSession } = useAuth();
  const isStaff = isAuthenticated && isInternalRole(user?.role);

  const [locked, setLocked] = useState(false);
  const [status, setStatus] = useState<WorkstationLockStatusResponse | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const idleTimerRef = useRef<number | null>(null);
  const lockingRef = useRef(false);

  const timeoutSeconds =
    status?.inactivityTimeoutSeconds ??
    (user?.role === "admin"
      ? DEFAULT_ADMIN_IDLE_SECONDS
      : DEFAULT_STAFF_IDLE_SECONDS);

  const triggerLock = useCallback(async () => {
    if (!isStaff || lockingRef.current || locked) return;
    lockingRef.current = true;
    try {
      const nextStatus = await workstationLockService.lock();
      setStatus(nextStatus);
      setLocked(true);
      setPassword("");
      setError("");
    } catch (err) {
      if (err instanceof ApiError && err.errorCode === "AUTH_014") {
        setLocked(true);
      }
    } finally {
      lockingRef.current = false;
    }
  }, [isStaff, locked]);

  // Listen to global AUTH_014 / manual lock events from httpClient or SessionSecurityMenu
  useEffect(() => {
    if (!isStaff) return;
    return subscribeWorkstationLock((isLocked, nextStatus) => {
      setLocked(isLocked);
      if (nextStatus) setStatus(nextStatus);
      if (isLocked) {
        setPassword("");
        setError("");
      }
    });
  }, [isStaff]);

  // Fetch initial lock status & role-based inactivity timeout once per authenticated staff session
  useEffect(() => {
    if (!isStaff) return;
    const controller = new AbortController();
    workstationLockService
      .status({ signal: controller.signal })
      .then((res) => {
        setStatus(res);
        setLocked(res.locked);
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
      });
    return () => controller.abort();
  }, [isStaff]);

  // Role-based inactivity timer (10 min admin, 15 min clinical staff)
  useEffect(() => {
    if (!isStaff || locked) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }

    const resetTimer = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        void triggerLock();
      }, timeoutSeconds * 1000);
    };

    resetTimer();
    const events: ReadonlyArray<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
    ];
    for (const eventName of events) {
      window.addEventListener(eventName, resetTimer, { passive: true });
    }

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      for (const eventName of events) {
        window.removeEventListener(eventName, resetTimer);
      }
    };
  }, [isStaff, locked, timeoutSeconds, triggerLock]);

  const handleUnlock = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const tokens = await workstationLockService.unlock(password, {
        omitAuth: shouldOmitAuthForWorkstationCall(),
      });
      completeAuthSession(tokens, user?.name);
      setLocked(false);
      setPassword("");
      setStatus((prev) => (prev ? { ...prev, locked: false, failedAttempts: 0 } : null));
      notifyWorkstationUnlocked();
      notifyWorkstationUnlockReconnect();
    } catch (err) {
      if (err instanceof ApiError && err.errorCode === "AUTH_017") {
        // 5 consecutive wrong passwords -> session revoked on backend
        clearSession({ broadcast: true });
        setLocked(false);
        return;
      }
      if (err instanceof ApiError && err.errorCode === "AUTH_015") {
        setLocked(false);
        notifyWorkstationUnlocked();
        return;
      }
      setError(getErrorMessage(err));
      setStatus((prev) =>
        prev && err instanceof ApiError && err.errorCode === "AUTH_016"
          ? { ...prev, failedAttempts: Math.min(prev.maxAttempts, prev.failedAttempts + 1) }
          : prev,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutFromLock = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await authService.logout(
        {},
        { omitAuth: shouldOmitAuthForWorkstationCall() },
      );
      clearSession({ broadcast: true });
      setLocked(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!isStaff || !locked) {
    return null;
  }

  const attemptsRemaining = status
    ? Math.max(0, status.maxAttempts - status.failedAttempts)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[var(--z-auth-lock)] flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-xl"
    >
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-clinical-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-surface text-brand-deep">
            <Lock aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <h2
              id={titleId}
              className="font-display text-lg font-bold text-text-primary"
            >
              Máy trạm đang bị khóa
            </h2>
            <p className="mt-1 text-xs text-text-muted">
              {user?.name ?? "Nhân viên"} · Biểu mẫu đang nhập được giữ nguyên.
              Nhập mật khẩu để tiếp tục làm việc.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleUnlock(e)} className="mt-5 space-y-4">
          <PasswordInput
            label="Mật khẩu tài khoản"
            autoFocus
            required
            disabled={busy}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu để mở khóa"
          />

          {attemptsRemaining !== null && status && status.failedAttempts > 0 && (
            <Notice tone="warning">
              Còn {attemptsRemaining}/{status.maxAttempts} lần thử trước khi
              phiên đăng nhập bị hủy.
            </Notice>
          )}

          {error && <Notice tone="error">{error}</Notice>}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => void handleLogoutFromLock()}
            >
              Đăng xuất
            </Button>
            <Button type="submit" disabled={busy || !password}>
              {busy ? "Đang mở khóa..." : "Mở khóa"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
