import { afterEach, describe, expect, it, vi } from "vitest";
import { registerPatientAccount } from "./patientRegistration";

const VALID_REQUEST = {
  patientCode: "BN-26-0099",
  citizenId: "079098000099",
  dateOfBirth: "1998-06-15",
  password: "PatientTest@2026!",
  healthDataConsent: true,
};

describe("registerPatientAccount", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("posts to /api/v1/public/patient-accounts without Authorization header and returns patientCode", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 201,
          success: true,
          message: "Đã tạo tài khoản",
          data: { patientCode: "BN-26-0099", username: "BN-26-0099" },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await registerPatientAccount(VALID_REQUEST);

    expect(result).toEqual({ ok: true, patientCode: "BN-26-0099" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/public/patient-accounts");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(JSON.parse(String(init.body))).toEqual(VALID_REQUEST);
  });

  it("maps 400 validation errors by field", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 400,
          success: false,
          errorCode: "SYS_002",
          message: "Dữ liệu không hợp lệ",
          data: {
            citizenId: "Số CCCD phải gồm đúng 12 chữ số",
            password: "Mật khẩu yếu",
            healthDataConsent:
              "Bạn cần đồng ý điều khoản lưu trữ và xử lý dữ liệu sức khỏe để đăng ký",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await registerPatientAccount(VALID_REQUEST);

    expect(result).toEqual({
      ok: false,
      message: "Dữ liệu không hợp lệ",
      fieldErrors: {
        citizenId: "Số CCCD phải gồm đúng 12 chữ số",
        password: "Mật khẩu yếu",
        healthDataConsent:
          "Bạn cần đồng ý điều khoản lưu trữ và xử lý dữ liệu sức khỏe để đăng ký",
      },
    });
  });

  it("surfaces backend message for 422 ACC_012 and 429 ACC_013", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 422,
            success: false,
            errorCode: "ACC_012",
            message:
              "Thông tin không khớp với hồ sơ bệnh nhân hoặc hồ sơ đã có tài khoản.",
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 429,
            success: false,
            errorCode: "ACC_013",
            message: "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.",
          }),
          { status: 429, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    expect(await registerPatientAccount(VALID_REQUEST)).toEqual({
      ok: false,
      message:
        "Thông tin không khớp với hồ sơ bệnh nhân hoặc hồ sơ đã có tài khoản.",
      fieldErrors: undefined,
    });
    expect(await registerPatientAccount(VALID_REQUEST)).toEqual({
      ok: false,
      message: "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.",
      fieldErrors: undefined,
    });
  });

  it("returns safe check-before-retry message on network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed")));

    const result = await registerPatientAccount(VALID_REQUEST);

    expect(result).toEqual({
      ok: false,
      message:
        "Không nhận được phản hồi từ máy chủ. Bạn có thể thử đăng nhập bằng thông tin vừa nhập trước khi gửi lại.",
    });
  });
});
