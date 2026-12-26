import type {
  AuthTokenResponse,
  ChangePasswordRequest,
  CurrentAccountResponse,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  MfaSetupResponse,
  OwnAccountProfileResponse,
  RecoveryCodesResponse,
  RegenerateRecoveryCodesRequest,
  UpdateOwnStaffProfileRequest,
} from "@/types/auth";
import type { AvatarUploadInitResponse } from "@/types/patient";
import { ApiError } from "./apiError";
import { httpClient } from "./httpClient";
import {
  clearSession,
  getAccessToken,
  notifySessionExpired,
  runSingleFlightRefresh,
} from "./tokenStore";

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
    return httpClient.post<LoginResponse>(
      `${AUTH_BASE}/staff/login`,
      { ...payload, identifier: payload.identifier.trim() },
      {
        skipAuth: true,
        skipRefresh: true,
      },
    );
  },

  loginPatient(payload: LoginRequest): Promise<LoginResponse> {
    return httpClient.post<LoginResponse>(
      `${AUTH_BASE}/patient/login`,
      { ...payload, identifier: payload.identifier.trim() },
      {
        skipAuth: true,
        skipRefresh: true,
      },
    );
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
      { code: code.replace(/\s+/g, "") },
      {
        token: mfaToken,
        skipRefresh: true,
      },
    );
  },

  verifyMfa(mfaToken: string, code: string): Promise<AuthTokenResponse> {
    return httpClient.post<AuthTokenResponse>(
      `${AUTH_BASE}/mfa/verify`,
      { code: code.replace(/\s+/g, "") },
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
      { recoveryCode: recoveryCode.replace(/\s+/g, "") },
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

  logout(
    request: LogoutRequest = {},
    options?: { omitAuth?: boolean },
  ): Promise<void> {
    return httpClient.post<void>(`${AUTH_BASE}/logout`, request, {
      skipAuth: options?.omitAuth,
      skipRefresh: true,
    });
  },

  changePassword(payload: ChangePasswordRequest): Promise<void> {
    return httpClient.post<void>(`${AUTH_BASE}/change-password`, payload);
  },

  getCurrentAccount(options?: {
    signal?: AbortSignal;
  }): Promise<CurrentAccountResponse> {
    return httpClient.get<CurrentAccountResponse>(`${AUTH_BASE}/me`, {
      signal: options?.signal,
    });
  },

  getOwnProfile(options?: {
    signal?: AbortSignal;
  }): Promise<OwnAccountProfileResponse> {
    return httpClient.get<OwnAccountProfileResponse>(`${AUTH_BASE}/me/profile`, {
      signal: options?.signal,
    });
  },

  updateOwnProfile(
    payload: UpdateOwnStaffProfileRequest,
  ): Promise<OwnAccountProfileResponse> {
    return httpClient.patch<OwnAccountProfileResponse>(
      `${AUTH_BASE}/me/profile`,
      payload,
    );
  },

  async uploadOwnAvatar(file: File): Promise<OwnAccountProfileResponse> {
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const contentType = file.type.trim().toLowerCase();
    if (!allowedTypes.has(contentType)) {
      throw new ApiError({
        status: 400,
        errorCode: "SYS_006",
        message: "Ảnh đại diện chỉ hỗ trợ định dạng JPEG, PNG hoặc WebP.",
      });
    }
    if (file.size < 1 || file.size > 5 * 1024 * 1024) {
      throw new ApiError({
        status: 400,
        errorCode: "SYS_006",
        message: "Kích thước ảnh đại diện tối đa 5 MB.",
      });
    }

    const init = await httpClient.post<AvatarUploadInitResponse>(
      `${AUTH_BASE}/me/avatar/upload-url`,
      { contentType, sizeBytes: file.size },
    );

    const uploadRes = await fetch(init.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": init.contentType },
      body: file,
    });
    if (!uploadRes.ok) {
      throw new ApiError({
        status: uploadRes.status,
        errorCode: "SYS_005",
        message: "Không thể tải ảnh đại diện lên máy chủ lưu trữ. Vui lòng thử lại.",
      });
    }

    return httpClient.post<OwnAccountProfileResponse>(
      `${AUTH_BASE}/me/avatar/confirm`,
      { objectKey: init.objectKey },
    );
  },

  async regenerateRecoveryCodes(
    payload: RegenerateRecoveryCodesRequest,
  ): Promise<RecoveryCodesResponse> {
    const body =
      "code" in payload && payload.code !== undefined
        ? { currentPassword: payload.currentPassword, code: payload.code }
        : {
            currentPassword: payload.currentPassword,
            recoveryCode: payload.recoveryCode,
          };

    const path = `${AUTH_BASE}/mfa/recovery-codes/regenerate`;
    const staleToken = getAccessToken() ?? undefined;

    try {
      return await httpClient.post<RecoveryCodesResponse>(path, body, {
        skipRefresh: true,
      });
    } catch (error) {
      // Only refresh on expired/invalid access token (SYS_008 or null errorCode),
      // never on AUTH_001/AUTH_005/AUTH_010 step-up failures which count toward lockout.
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        (error.errorCode === "SYS_008" || error.errorCode === null)
      ) {
        const refreshed = await runSingleFlightRefresh(staleToken);
        if (refreshed) {
          return httpClient.post<RecoveryCodesResponse>(path, body, {
            skipRefresh: true,
          });
        }
        clearSession();
        notifySessionExpired();
      }
      throw error;
    }
  },
};

export default authService;

