import { ApiError, toApiError } from "./apiError";
import { authService } from "./authService";
import {
  clearSession,
  getAccessToken,
  runSingleFlightRefreshWithResult,
  setSession,
} from "./tokenStore";

export async function performTokenRefresh(): Promise<string | null> {
  const response = await authService.refreshToken();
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
 * End the session only after backend revocation is confirmed (or refresh
 * confirms no valid session remains on the server). If the current access
 * token is rejected with 401, refreshes once and retries `POST /logout`.
 */
export async function confirmServerLogout(options?: {
  allDevices?: boolean;
}): Promise<void> {
  const payload = { allDevices: options?.allDevices };
  const initialToken = getAccessToken();

  if (initialToken) {
    try {
      await authService.logout(payload);
      clearSession({ broadcast: true });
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
      clearSession({ broadcast: true });
      return;
    } catch (retryError) {
      throw toApiError(retryError);
    }
  }

  if (refreshResult.terminal) {
    clearSession({ broadcast: true });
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
}

