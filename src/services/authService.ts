import type {
  AuthTokenResponse,
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  MfaSetupResponse,
} from "@/types/auth";
import { httpClient } from "./httpClient";

const AUTH_BASE = "/v1/auth";
const MAX_MFA_SETUP_CACHE_ENTRIES = 10;
const mfaSetupCache = new Map<string, Promise<MfaSetupResponse>>();

export function clearMfaSetupCache(mfaToken?: string): void {
  if (mfaToken) {
    mfaSetupCache.delete(mfaToken);
  } else {
    mfaSetupCache.clear();
  }
}

export const authService = {
  loginStaff(payload: LoginRequest): Promise<LoginResponse> {
    return httpClient.post<LoginResponse>(`${AUTH_BASE}/staff/login`, payload, {
      skipAuth: true,
      skipRefresh: true,
    });
  },

  loginPatient(payload: LoginRequest): Promise<LoginResponse> {
    return httpClient.post<LoginResponse>(`${AUTH_BASE}/patient/login`, payload, {
      skipAuth: true,
      skipRefresh: true,
    });
  },

  beginMfaSetup(mfaToken: string): Promise<MfaSetupResponse> {
    const cached = mfaSetupCache.get(mfaToken);
    if (cached) {
      return cached;
    }

    if (mfaSetupCache.size >= MAX_MFA_SETUP_CACHE_ENTRIES) {
      const oldestKey = mfaSetupCache.keys().next().value;
      if (oldestKey !== undefined) {
        mfaSetupCache.delete(oldestKey);
      }
    }

    const request = httpClient
      .post<MfaSetupResponse>(`${AUTH_BASE}/mfa/setup`, undefined, {
        token: mfaToken,
        skipRefresh: true,
      })
      .catch((error: unknown) => {
        mfaSetupCache.delete(mfaToken);
        throw error;
      });

    mfaSetupCache.set(mfaToken, request);
    return request;
  },

  confirmMfaSetup(
    mfaToken: string,
    code: string,
  ): Promise<AuthTokenResponse> {
    return httpClient.post<AuthTokenResponse>(
      `${AUTH_BASE}/mfa/setup/confirm`,
      { code },
      {
        token: mfaToken,
        skipRefresh: true,
      },
    );
  },

  verifyMfa(mfaToken: string, code: string): Promise<AuthTokenResponse> {
    return httpClient.post<AuthTokenResponse>(
      `${AUTH_BASE}/mfa/verify`,
      { code },
      {
        token: mfaToken,
        skipRefresh: true,
      },
    );
  },

  verifyRecoveryCode(
    mfaToken: string,
    recoveryCode: string,
  ): Promise<AuthTokenResponse> {
    return httpClient.post<AuthTokenResponse>(
      `${AUTH_BASE}/mfa/recovery-verify`,
      { recoveryCode },
      {
        token: mfaToken,
        skipRefresh: true,
      },
    );
  },

  refreshToken(): Promise<AuthTokenResponse> {
    return httpClient.post<AuthTokenResponse>(
      `${AUTH_BASE}/refresh`,
      undefined,
      {
        skipAuth: true,
        skipRefresh: true,
      },
    );
  },

  logout(request: LogoutRequest = {}): Promise<void> {
    return httpClient.post<void>(`${AUTH_BASE}/logout`, request, {
      skipRefresh: true,
    });
  },

  changePassword(payload: ChangePasswordRequest): Promise<void> {
    return httpClient.post<void>(`${AUTH_BASE}/change-password`, payload);
  },
};

export default authService;

