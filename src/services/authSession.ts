import { ApiError, toApiError } from "./apiError";
import { authService } from "./authService";
import {
  clearSession,
  getAccessToken,
  getSessionEpoch,
  runSingleFlightRefreshWithResult,
  setSession,
} from "./tokenStore";

export async function performTokenRefresh(): Promise<string | null> {
  const epochBefore = getSessionEpoch();
  const response = await authService.refreshToken();
  // Discard delayed refresh responses if the user logged out or switched accounts while the call was in flight (PO-03).
  if (getSessionEpoch() !== epochBefore) {
    return null;
  }
  const decoded = setSession(response.accessToken);
  if (!decoded) {
    throw new ApiError({
      status: 500,
      errorCode: null,
      message: "Phản hồi làm mới phiên từ máy chủ không hợp lệ.",
    });
  }
  return response.accessToken;
}

/**
 * End the session on the backend and ALWAYS clear local session state across tabs so an offline or
 * server-error logout never leaves sensitive views open (PO-02). If server revocation could not be
 * confirmed, throws the underlying ApiError after clearing local state so the caller can warn the user.
 */
export async function confirmServerLogout(options?: {
  allDevices?: boolean;
}): Promise<void> {
  const payload = { allDevices: options?.allDevices };
  const initialToken = getAccessToken();

  try {
    if (initialToken) {
      try {
        await authService.logout(payload);
        return;
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.status !== 401) {
          throw apiError;
        }
      }
    }

    const refreshResult = await runSingleFlightRefreshWithResult(
      initialToken ?? undefined,
    );

    if (refreshResult.accessToken) {
      try {
        await authService.logout(payload);
        return;
      } catch (retryError) {
        throw toApiError(retryError);
      }
    }

    if (refreshResult.terminal) {
      return;
    }

    throw (
      refreshResult.error ??
      new ApiError({
        status: 0,
        errorCode: null,
        message: "Không thể xác nhận đăng xuất với máy chủ. Vui lòng thử lại.",
      })
    );
  } finally {
    clearSession({ broadcast: true });
  }
}

