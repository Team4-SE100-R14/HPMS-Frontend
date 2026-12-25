import type {
  AuthTokenResponse,
  WorkstationLockStatusResponse,
} from "@/types/auth";
import { httpClient } from "./httpClient";
import { getAccessToken, getSessionClaims } from "./tokenStore";

export {
  notifyWorkstationLocked,
  notifyWorkstationUnlocked,
  notifyWorkstationUnlockReconnect,
  subscribeWorkstationLock,
  subscribeWorkstationUnlockReconnect,
} from "./workstationLockEvents";

const WORKSTATION_BASE = "/v1/auth/workstation";

/**
 * Return true when the access token is missing or expired so cookie-backed
 * workstation endpoints (`/status`, `/unlock`, `/logout`) omit `Authorization`
 * and let the backend identify the session via the HttpOnly refresh cookie.
 */
export function shouldOmitAuthForWorkstationCall(
  token: string | null = getAccessToken(),
  expEpochSec: number | null | undefined = getSessionClaims()?.exp,
): boolean {
  if (!token) return true;
  if (typeof expEpochSec === "number" && expEpochSec * 1000 <= Date.now()) {
    return true;
  }
  return false;
}

export const workstationLockService = {
  lock(): Promise<WorkstationLockStatusResponse> {
    return httpClient.post<WorkstationLockStatusResponse>(
      `${WORKSTATION_BASE}/lock`,
      undefined,
      { skipRefresh: true },
    );
  },

  status(options?: {
    omitAuth?: boolean;
    signal?: AbortSignal;
  }): Promise<WorkstationLockStatusResponse> {
    const omitAuth = options?.omitAuth ?? shouldOmitAuthForWorkstationCall();
    return httpClient.get<WorkstationLockStatusResponse>(
      `${WORKSTATION_BASE}/status`,
      {
        skipAuth: omitAuth,
        skipRefresh: true,
        signal: options?.signal,
      },
    );
  },

  unlock(
    password: string,
    options?: { omitAuth?: boolean },
  ): Promise<AuthTokenResponse> {
    const omitAuth = options?.omitAuth ?? shouldOmitAuthForWorkstationCall();
    return httpClient.post<AuthTokenResponse>(
      `${WORKSTATION_BASE}/unlock`,
      { password },
      {
        skipAuth: omitAuth,
        skipRefresh: true,
      },
    );
  },
};

export default workstationLockService;
