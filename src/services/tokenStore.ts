import type { AuthUser } from "@/types/account";
import type { AccessTokenClaims } from "@/types/auth";
import { claimsToAuthUser, decodeAccessToken, isTokenExpired } from "@/utils/jwt";
import { ApiError, toApiError } from "./apiError";
import { clearApiCache } from "./apiCache";

export interface RefreshResult {
  accessToken: string | null;
  error: ApiError | null;
  terminal: boolean;
}

type RefreshHandler = () => Promise<string | null>;
type SessionListener = () => void;

type SyncMessage =
  | {
      type: "REFRESH_SUCCESS";
      senderId: string;
      accessToken: string;
      timestamp: number;
    }
  | {
      type: "REFRESH_FAILURE";
      senderId: string;
      terminal: boolean;
      status: number;
      errorCode: string | null;
      message: string;
      timestamp: number;
    }
  | {
      type: "SESSION_CLEARED";
      senderId: string;
      timestamp: number;
    };

const SYNC_CHANNEL_NAME = "hpms:auth:sync";
const REFRESH_LOCK_NAME = "hpms:auth:refresh";
const FALLBACK_LOCK_KEY = "hpms:auth:refresh:lock";
const FALLBACK_LOCK_TTL_MS = 15_000;
const FALLBACK_LOCK_POLL_MS = 50;

const TAB_ID =
  typeof globalThis.crypto !== "undefined" &&
  typeof globalThis.crypto.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`;

let currentAccessToken: string | null = null;
let currentClaims: AccessTokenClaims | null = null;
let currentDisplayHint: string | null = null;
let currentAvatarUrl: string | null = null;
let sessionEpoch = 0;
let lastSessionClearedAt = 0;

let refreshHandler: RefreshHandler | null = null;
let activeRefreshPromise: Promise<RefreshResult> | null = null;
let bootstrapPromise: Promise<string | null> | null = null;
let sessionExpiredCallback: (() => void) | null = null;

let syncChannel: BroadcastChannel | null = null;
let lastRemoteSync: { timestamp: number; result: RefreshResult } | null = null;
const remoteSyncWaiters = new Set<() => void>();

const listeners = new Set<SessionListener>();

function isTerminalRefreshError(error: ApiError): boolean {
  return (
    error.status === 401 ||
    error.errorCode === "AUTH_011" ||
    error.errorCode === "AUTH_003" ||
    error.errorCode === "AUTH_004"
  );
}

function notifyRemoteSyncWaiters(): void {
  remoteSyncWaiters.forEach((resolve) => resolve());
  remoteSyncWaiters.clear();
}

function handleSyncMessage(raw: unknown): void {
  if (!raw || typeof raw !== "object") return;
  const msg = raw as Partial<SyncMessage>;
  if (!msg.senderId || msg.senderId === TAB_ID) return;

  const timestamp =
    typeof msg.timestamp === "number" ? msg.timestamp : Date.now();

  switch (msg.type) {
    case "REFRESH_SUCCESS": {
      if (typeof msg.accessToken !== "string" || !msg.accessToken) return;
      const msgStartedAt =
        typeof (msg as { startedAt?: unknown }).startedAt === "number"
          ? ((msg as { startedAt: number }).startedAt)
          : timestamp;
      // Discard delayed refreshes from before a logout (PO-03).
      if (lastSessionClearedAt > 0 && msgStartedAt <= lastSessionClearedAt) {
        return;
      }
      const incomingClaims = decodeAccessToken(msg.accessToken);
      if (!incomingClaims) return;
      // Never overwrite an active switched account with a delayed refresh from a different subject.
      if (currentClaims && currentClaims.sub !== incomingClaims.sub) {
        return;
      }
      const decoded = setSession(msg.accessToken);
      if (decoded) {
        lastRemoteSync = {
          timestamp,
          result: { accessToken: msg.accessToken, error: null, terminal: false },
        };
        notifyRemoteSyncWaiters();
      }
      break;
    }
    case "REFRESH_FAILURE": {
      const terminal = Boolean(msg.terminal);
      const apiError = new ApiError({
        status: typeof msg.status === "number" ? msg.status : 0,
        errorCode: typeof msg.errorCode === "string" ? msg.errorCode : null,
        message:
          typeof msg.message === "string" && msg.message
            ? msg.message
            : "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      });
      lastRemoteSync = {
        timestamp,
        result: { accessToken: null, error: apiError, terminal },
      };
      if (terminal) {
        clearSession();
      }
      notifyRemoteSyncWaiters();
      break;
    }
    case "SESSION_CLEARED": {
      clearSession();
      notifyRemoteSyncWaiters();
      break;
    }
    default:
      break;
  }
}

function ensureSyncChannel(): BroadcastChannel | null {
  if (syncChannel) {
    return syncChannel;
  }
  if (typeof globalThis.BroadcastChannel !== "function") {
    return null;
  }
  try {
    const channel = new globalThis.BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      handleSyncMessage(event.data);
    };
    syncChannel = channel;
    return channel;
  } catch {
    return null;
  }
}

function postSyncMessage(message: SyncMessage): void {
  const channel = ensureSyncChannel();
  if (!channel) return;
  try {
    channel.postMessage(message);
  } catch {
    // Ignore closed-channel or structured-clone errors.
  }
}

function readSafeLocalStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage !== "undefined"
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

async function withLocalStorageLock<T>(fn: () => Promise<T>): Promise<T> {
  const storage = readSafeLocalStorage();
  if (!storage) {
    return fn();
  }

  // Non-secret lease metadata only; never persist access tokens in localStorage.
  const deadline = Date.now() + FALLBACK_LOCK_TTL_MS;
  let acquired = false;

  while (Date.now() < deadline) {
    const now = Date.now();
    try {
      const existingRaw = storage.getItem(FALLBACK_LOCK_KEY);
      let isFree = !existingRaw;
      if (existingRaw) {
        try {
          const parsed = JSON.parse(existingRaw) as {
            owner?: string;
            expiresAt?: number;
          };
          if (
            typeof parsed.expiresAt !== "number" ||
            parsed.expiresAt <= now
          ) {
            isFree = true;
          }
        } catch {
          isFree = true;
        }
      }

      if (isFree) {
        storage.setItem(
          FALLBACK_LOCK_KEY,
          JSON.stringify({
            owner: TAB_ID,
            expiresAt: now + FALLBACK_LOCK_TTL_MS,
          }),
        );
        const verifyRaw = storage.getItem(FALLBACK_LOCK_KEY);
        if (verifyRaw) {
          const verified = JSON.parse(verifyRaw) as { owner?: string };
          if (verified.owner === TAB_ID) {
            acquired = true;
            break;
          }
        }
      }
    } catch {
      return fn();
    }

    await sleep(FALLBACK_LOCK_POLL_MS);
  }

  try {
    return await fn();
  } finally {
    if (acquired) {
      try {
        const currentRaw = storage.getItem(FALLBACK_LOCK_KEY);
        if (currentRaw) {
          const parsed = JSON.parse(currentRaw) as { owner?: string };
          if (parsed.owner === TAB_ID) {
            storage.removeItem(FALLBACK_LOCK_KEY);
          }
        }
      } catch {
        // Ignore storage cleanup errors.
      }
    }
  }
}

async function withCrossTabRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (locks && typeof locks.request === "function") {
    let lockEntered = false;
    try {
      return await locks.request(REFRESH_LOCK_NAME, async () => {
        lockEntered = true;
        return fn();
      });
    } catch (error) {
      if (
        !lockEntered &&
        error instanceof Error &&
        error.name === "SecurityError"
      ) {
        return withLocalStorageLock(fn);
      }
      if (lockEntered) {
        throw error;
      }
      return withLocalStorageLock(fn);
    }
  }

  return withLocalStorageLock(fn);
}

function emitChange(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Keep notifying other subscribers if one throws.
    }
  });
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function registerRefreshHandler(handler: RefreshHandler | null): void {
  refreshHandler = handler;
}

export function setOnSessionExpired(handler: (() => void) | null): void {
  sessionExpiredCallback = handler;
}

export function notifySessionExpired(): void {
  sessionExpiredCallback?.();
}

export function getSessionEpoch(): number {
  return sessionEpoch;
}

export function setSession(
  accessToken: string,
  displayHint?: string | null,
): AccessTokenClaims | null {
  const decoded = decodeAccessToken(accessToken);
  if (!decoded) {
    clearSession();
    return null;
  }

  const previousSub = currentClaims?.sub ?? null;
  const accountChanged = previousSub !== null && previousSub !== decoded.sub;
  if (accountChanged) {
    sessionEpoch += 1;
  }

  currentAccessToken = accessToken;
  currentClaims = decoded;
  if (displayHint !== undefined) {
    currentDisplayHint = displayHint?.trim() || null;
  } else if (accountChanged) {
    currentDisplayHint = null;
  }
  if (accountChanged) {
    currentAvatarUrl = null;
  }
  bootstrapPromise = null;
  emitChange();
  return decoded;
}

export function setSessionProfileHint(patch: {
  displayName?: string | null;
  avatarUrl?: string | null;
}): void {
  let changed = false;
  if (patch.displayName !== undefined) {
    const nextName = patch.displayName?.trim() || null;
    if (nextName && nextName !== currentDisplayHint) {
      currentDisplayHint = nextName;
      changed = true;
    }
  }
  if (patch.avatarUrl !== undefined) {
    const nextAvatar = patch.avatarUrl?.trim() || null;
    if (nextAvatar !== currentAvatarUrl) {
      currentAvatarUrl = nextAvatar;
      changed = true;
    }
  }
  if (changed) {
    emitChange();
  }
}

export function clearSession(options?: { broadcast?: boolean }): void {
  const hadSession =
    currentAccessToken !== null ||
    currentClaims !== null ||
    currentDisplayHint !== null ||
    currentAvatarUrl !== null;

  sessionEpoch += 1;
  lastSessionClearedAt = Date.now();
  currentAccessToken = null;
  currentClaims = null;
  currentDisplayHint = null;
  currentAvatarUrl = null;
  bootstrapPromise = null;
  clearApiCache();

  if (hadSession) {
    emitChange();
  }

  if (options?.broadcast) {
    postSyncMessage({
      type: "SESSION_CLEARED",
      senderId: TAB_ID,
      timestamp: lastSessionClearedAt,
    });
  }
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}

export function getSessionClaims(): AccessTokenClaims | null {
  return currentClaims;
}

export function getSessionUser(): AuthUser | null {
  if (!currentClaims) return null;
  const base = claimsToAuthUser(currentClaims, currentDisplayHint);
  if (!base) return null;
  return currentAvatarUrl ? { ...base, avatar: currentAvatarUrl } : base;
}

/**
 * Deduplicate concurrent refresh calls both within the current tab and across
 * same-origin tabs so rotated refresh cookies are never replayed.
 */
export async function runSingleFlightRefreshWithResult(
  staleToken?: string,
): Promise<RefreshResult> {
  const channel = ensureSyncChannel();

  if (
    staleToken &&
    currentAccessToken &&
    currentAccessToken !== staleToken &&
    currentClaims &&
    !isTokenExpired(currentClaims, 5)
  ) {
    return {
      accessToken: currentAccessToken,
      error: null,
      terminal: false,
    };
  }

  if (!refreshHandler) {
    return {
      accessToken: null,
      error: null,
      terminal: true,
    };
  }

  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const handler = refreshHandler;
  const startedAt = Date.now();
  const epochAtStart = sessionEpoch;
  const tokenBeforeWait = currentAccessToken;

  activeRefreshPromise = (async (): Promise<RefreshResult> => {
    try {
      return await withCrossTabRefreshLock(async () => {
        if (sessionEpoch !== epochAtStart) {
          return {
            accessToken: null,
            error: null,
            terminal: true,
          };
        }
        if (
          Date.now() > startedAt &&
          channel &&
          (!lastRemoteSync || lastRemoteSync.timestamp < startedAt)
        ) {
          await sleep(0);
        }
        if (sessionEpoch !== epochAtStart) {
          return {
            accessToken: null,
            error: null,
            terminal: true,
          };
        }

        if (
          currentAccessToken &&
          currentAccessToken !== tokenBeforeWait &&
          (!staleToken || currentAccessToken !== staleToken) &&
          currentClaims &&
          !isTokenExpired(currentClaims, 5)
        ) {
          return {
            accessToken: currentAccessToken,
            error: null,
            terminal: false,
          };
        }

        if (lastRemoteSync && lastRemoteSync.timestamp >= startedAt) {
          if (
            lastRemoteSync.result.accessToken ||
            lastRemoteSync.result.terminal
          ) {
            return lastRemoteSync.result;
          }
        }

        try {
          const token = await handler();
          // If the user logged out or switched accounts while refresh was in flight, discard the stale token (PO-03).
          if (sessionEpoch !== epochAtStart) {
            return {
              accessToken: null,
              error: null,
              terminal: true,
            };
          }
          if (token) {
            postSyncMessage({
              type: "REFRESH_SUCCESS",
              senderId: TAB_ID,
              accessToken: token,
              startedAt,
              timestamp: Date.now(),
            } as SyncMessage);
            return {
              accessToken: token,
              error: null,
              terminal: false,
            };
          }
          return {
            accessToken: null,
            error: null,
            terminal: true,
          };
        } catch (error) {
          if (sessionEpoch !== epochAtStart) {
            return {
              accessToken: null,
              error: null,
              terminal: true,
            };
          }
          const apiError = toApiError(error);
          const terminal = isTerminalRefreshError(apiError);
          postSyncMessage({
            type: "REFRESH_FAILURE",
            senderId: TAB_ID,
            terminal,
            status: apiError.status,
            errorCode: apiError.errorCode,
            message: apiError.message,
            timestamp: Date.now(),
          });
          return {
            accessToken: null,
            error: apiError,
            terminal,
          };
        }
      });
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

/**
 * Deduplicate concurrent refresh calls at module scope and across tabs so
 * React StrictMode, parallel 401 responses, and multi-tab refreshes never reuse
 * an already-rotated refresh token.
 */
export async function runSingleFlightRefresh(
  staleToken?: string,
): Promise<string | null> {
  const result = await runSingleFlightRefreshWithResult(staleToken);
  return result.accessToken;
}

/**
 * Deduplicate initial mount session restore across React 19 StrictMode double-mounts.
 */
export async function bootstrapSessionOnce(): Promise<string | null> {
  if (currentAccessToken && currentClaims) {
    return currentAccessToken;
  }
  if (!refreshHandler) {
    return null;
  }
  if (!bootstrapPromise) {
    bootstrapPromise = runSingleFlightRefresh();
  }
  return bootstrapPromise;
}

/**
 * Reset all in-memory auth state. Intended strictly for unit tests.
 */
export function resetTokenStoreForTests(): void {
  currentAccessToken = null;
  currentClaims = null;
  currentDisplayHint = null;
  currentAvatarUrl = null;
  sessionEpoch = 0;
  lastSessionClearedAt = 0;
  refreshHandler = null;
  activeRefreshPromise = null;
  bootstrapPromise = null;
  clearApiCache();
  sessionExpiredCallback = null;
  lastRemoteSync = null;
  notifyRemoteSyncWaiters();
  listeners.clear();

  if (syncChannel) {
    try {
      syncChannel.close();
    } catch {
      // Ignore close errors in tests.
    }
    syncChannel = null;
  }

  const storage = readSafeLocalStorage();
  if (storage) {
    try {
      storage.removeItem(FALLBACK_LOCK_KEY);
    } catch {
      // Ignore storage cleanup errors.
    }
  }
}

