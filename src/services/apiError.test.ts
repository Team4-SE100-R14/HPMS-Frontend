import { describe, expect, it } from "vitest";
import {
  ApiError,
  ERROR_CODE_MESSAGES,
  getErrorMessage,
  isAbortError,
  parseBaseResponseError,
  toApiError,
} from "./apiError";

describe("apiError", () => {
  it("extracts backend Vietnamese message and errorCode from BaseResponse", () => {
    const err = parseBaseResponseError(423, {
      timestamp: "2026-12-06T10:00:00Z",
      status: 423,
      success: false,
      errorCode: "AUTH_002",
      message:
        "Tài khoản đang bị khóa tạm thời do nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút hoặc liên hệ Quản trị viên.",
    });

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(423);
    expect(err.errorCode).toBe("AUTH_002");
    expect(err.message).toContain("khóa tạm thời");
  });

  it("extracts validation fieldErrors when errorCode is SYS_002", () => {
    const err = parseBaseResponseError(400, {
      status: 400,
      success: false,
      errorCode: "SYS_002",
      message: "Tên đăng nhập không được để trống",
      data: {
        identifier: "Tên đăng nhập không được để trống",
        password: "Mật khẩu không được để trống",
      },
    });

    expect(err.status).toBe(400);
    expect(err.errorCode).toBe("SYS_002");
    expect(err.fieldErrors).toEqual({
      identifier: "Tên đăng nhập không được để trống",
      password: "Mật khẩu không được để trống",
    });
  });

  it("falls back to ERROR_CODE_MESSAGES when backend message is blank", () => {
    const err = parseBaseResponseError(403, {
      status: 403,
      success: false,
      errorCode: "AUTH_003",
      message: "   ",
    });

    expect(err.message).toBe("Tài khoản đã bị vô hiệu hóa.");
  });

  it("handles non-JSON proxy error responses gracefully", () => {
    const err = parseBaseResponseError(502, null);

    expect(err.status).toBe(502);
    expect(err.errorCode).toBeNull();
    expect(err.message).toContain("Không thể kết nối đến máy chủ");
  });

  it("maps TypeError and timeout AbortError to friendly Vietnamese messages", () => {
    const networkErr = toApiError(new TypeError("Failed to fetch"));
    expect(networkErr.isNetworkError).toBe(true);
    expect(getErrorMessage(networkErr)).toContain("Không thể kết nối");

    const timeoutSignal = toApiError(new DOMException("Aborted", "AbortError"), true);
    expect(timeoutSignal.isTimeout).toBe(true);
    expect(timeoutSignal.status).toBe(408);
  });

  it("detects client-initiated abort errors without confusing timeouts", () => {
    const abortedApiError = new ApiError({
      status: 0,
      errorCode: null,
      message: "Yêu cầu đã bị hủy.",
      isAborted: true,
    });
    const timeoutApiError = new ApiError({
      status: 408,
      errorCode: null,
      message: "Timeout",
      isTimeout: true,
    });
    const namedError = new Error("Aborted");
    namedError.name = "AbortError";

    expect(isAbortError(abortedApiError)).toBe(true);
    expect(isAbortError(timeoutApiError)).toBe(false);
    expect(isAbortError(new DOMException("Aborted", "AbortError"))).toBe(true);
    expect(isAbortError(namedError)).toBe(true);
    expect(isAbortError(new Error("Other"))).toBe(false);
  });

  it("retains merged Account, Paraclinical, and Report error code mappings", () => {
    expect(ERROR_CODE_MESSAGES.ACC_012).toBeTruthy();
    expect(ERROR_CODE_MESSAGES.CLS_001).toBeTruthy();
    expect(ERROR_CODE_MESSAGES.RPT_001).toBeTruthy();
    expect(ERROR_CODE_MESSAGES.RPT_002).toBeTruthy();
    expect(ERROR_CODE_MESSAGES.RPT_004).toBeTruthy();
    expect(ERROR_CODE_MESSAGES.RPT_010).toBeTruthy();

    const rptErr = parseBaseResponseError(404, {
      status: 404,
      success: false,
      errorCode: "RPT_010",
      message: " ",
    });
    expect(rptErr.message).toBe("Không tìm thấy bản ghi nhật ký này.");
  });
});

