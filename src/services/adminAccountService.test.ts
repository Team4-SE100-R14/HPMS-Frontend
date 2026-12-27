import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffAccountResponse } from "@/types/account";
import {
  adminAccountService,
  buildStaffUpdatePayload,
} from "./adminAccountService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAdminJwt(sub = "usr_admin_001"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "ADMIN",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_STAFF: StaffAccountResponse = {
  staffId: "NV-26-0001",
  fullName: "BS. Nguyễn Văn Minh",
  dateOfBirth: "1988-05-10",
  gender: "MALE",
  address: "123 Nguyễn Văn Cừ, Q.5, TP.HCM",
  role: "DOCTOR",
  status: "ACTIVE",
  departmentCodes: ["DEP_OUTPATIENT", "DEP_EMERGENCY"],
  citizenIdMasked: "0790******34",
  phoneNumberMasked: "0912***678",
  mfaEnrolled: true,
  recoveryCodesRemaining: 6,
  mustChangePassword: false,
  lastLoginAt: "2026-12-10T08:00:00Z",
  createdAt: "2026-11-01T08:00:00Z",
};

describe("adminAccountService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeAdminJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetTokenStoreForTests();
  });

  it("lists staff accounts with 0-based page, trimmed filters, and pagination metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        timestamp: "2026-12-12T10:00:00Z",
        status: 200,
        success: true,
        data: [SAMPLE_STAFF],
        pagination: {
          page: 1,
          size: 10,
          totalElements: 21,
          totalPages: 3,
          hasNext: true,
          hasPrevious: true,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await adminAccountService.listStaffAccounts({
      q: "  Minh  ",
      role: "DOCTOR",
      status: "ACTIVE",
      departmentCode: "DEP_OUTPATIENT",
      page: 1,
      size: 10,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("GET");
    const parsedUrl = new URL(url, "http://localhost");
    expect(parsedUrl.pathname).toBe("/api/v1/admin/staff-accounts");
    expect(parsedUrl.searchParams.get("q")).toBe("Minh");
    expect(parsedUrl.searchParams.get("role")).toBe("DOCTOR");
    expect(parsedUrl.searchParams.get("status")).toBe("ACTIVE");
    expect(parsedUrl.searchParams.get("departmentCode")).toBe("DEP_OUTPATIENT");
    expect(parsedUrl.searchParams.get("page")).toBe("1");
    expect(parsedUrl.searchParams.get("size")).toBe("10");

    expect(result.items).toEqual([SAMPLE_STAFF]);
    expect(result.pagination.totalElements).toBe(21);
    expect(result.pagination.totalPages).toBe(3);
  });

  it("omits blank query params when listing staff accounts", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: 200,
        success: true,
        data: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await adminAccountService.listStaffAccounts({
      q: "   ",
      departmentCode: " ",
      page: 0,
      size: 20,
    });

    const [url] = fetchMock.mock.calls[0] as [string];
    const parsedUrl = new URL(url, "http://localhost");
    expect(parsedUrl.searchParams.has("q")).toBe(false);
    expect(parsedUrl.searchParams.has("departmentCode")).toBe(false);
    expect(parsedUrl.searchParams.get("page")).toBe("0");
  });

  it("calls staff detail, create, update, lock, unlock, resetPassword, and resetMfa endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: SAMPLE_STAFF }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: {
              account: SAMPLE_STAFF,
              temporaryPassword: "Srv#TempPassword99",
            },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: SAMPLE_STAFF }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: 200, success: true }))
      .mockResolvedValueOnce(jsonResponse({ status: 200, success: true }))
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            staffId: "NV-26-0001",
            temporaryPassword: "New#ServerPassword12",
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: 200, success: true }));

    vi.stubGlobal("fetch", fetchMock);

    const fetched = await adminAccountService.getStaffAccount("NV-26-0001");
    expect(fetched.staffId).toBe("NV-26-0001");

    const created = await adminAccountService.createStaffAccount({
      fullName: "BS. Nguyễn Văn Minh",
      dateOfBirth: "1988-05-10",
      gender: "MALE",
      phoneNumber: "0912345678",
      citizenId: "079088001234",
      address: "123 Nguyễn Văn Cừ, Q.5, TP.HCM",
      role: "DOCTOR",
      departmentCodes: ["DEP_OUTPATIENT"],
    });
    expect(created.temporaryPassword).toBe("Srv#TempPassword99");

    await adminAccountService.updateStaffAccount("NV-26-0001", {
      address: "456 Lê Hồng Phong",
    });
    await adminAccountService.lockStaffAccount("NV-26-0001", "  Tạm nghỉ phép  ");
    await adminAccountService.unlockStaffAccount("NV-26-0001");
    const resetPw = await adminAccountService.resetStaffPassword("NV-26-0001");
    expect(resetPw.temporaryPassword).toBe("New#ServerPassword12");

    await adminAccountService.resetStaffMfa(
      "NV-26-0001",
      "Đã xác minh CCCD trực tiếp tại phòng KHTH",
    );

    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/admin/staff-accounts/NV-26-0001",
    );
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe("PATCH");
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      "/api/v1/admin/staff-accounts/NV-26-0001/lock",
    );
    expect(fetchMock.mock.calls[3]?.[1]?.body).toBe(
      JSON.stringify({ reason: "Tạm nghỉ phép" }),
    );
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      "/api/v1/admin/staff-accounts/NV-26-0001/unlock",
    );
    expect(fetchMock.mock.calls[5]?.[0]).toBe(
      "/api/v1/admin/staff-accounts/NV-26-0001/reset-password",
    );
    expect(fetchMock.mock.calls[6]?.[0]).toBe(
      "/api/v1/admin/staff-accounts/NV-26-0001/reset-mfa",
    );
  });

  it("calls patient lookup, lock, unlock, resetPassword, and resetMfa endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            patientCode: "BN-26-0001",
            fullName: "Nguyễn Văn An",
            status: "ACTIVE",
            mfaEnrolled: true,
            recoveryCodesRemaining: 4,
            mustChangePassword: false,
            lastLoginAt: "2026-12-11T09:00:00Z",
            accountCreatedAt: "2026-11-05T09:00:00Z",
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: 200, success: true }))
      .mockResolvedValueOnce(jsonResponse({ status: 200, success: true }))
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            patientCode: "BN-26-0001",
            temporaryPassword: "Pat#TempPass44",
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: 200, success: true }));

    vi.stubGlobal("fetch", fetchMock);

    const patient = await adminAccountService.getPatientAccount(" BN-26-0001 ");
    expect(patient.patientCode).toBe("BN-26-0001");

    await adminAccountService.lockPatientAccount(
      "BN-26-0001",
      "Yêu cầu khóa từ người bệnh",
    );
    await adminAccountService.unlockPatientAccount("BN-26-0001");
    const resetPw =
      await adminAccountService.resetPatientPassword("BN-26-0001");
    expect(resetPw.temporaryPassword).toBe("Pat#TempPass44");

    await adminAccountService.resetPatientMfa(
      "BN-26-0001",
      "Người bệnh đổi điện thoại mới và đã đối chiếu giấy tờ",
    );

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/admin/patient-accounts/BN-26-0001",
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "/api/v1/admin/patient-accounts/BN-26-0001/lock",
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "/api/v1/admin/patient-accounts/BN-26-0001/unlock",
    );
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      "/api/v1/admin/patient-accounts/BN-26-0001/reset-password",
    );
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      "/api/v1/admin/patient-accounts/BN-26-0001/reset-mfa",
    );
  });

  it("calls patient health-record lock endpoint with trimmed reason and returns updated record", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        status: 200,
        success: true,
        data: {
          patientCode: "BN-26-0001",
          fullName: "Nguyễn Văn An",
          status: "NO_ACCOUNT",
          mfaEnrolled: false,
          recoveryCodesRemaining: 0,
          mustChangePassword: false,
          lastLoginAt: null,
          accountCreatedAt: null,
          healthRecordId: "HSSK-26-0001",
          healthRecordStatus: "LOCKED",
          healthRecordLockReason: "Đóng hồ sơ lưu trữ",
          healthRecordLockedAt: "2026-12-27T13:30:00Z",
        },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);

    const locked = await adminAccountService.lockPatientHealthRecord(
      " BN-26-0001 ",
      "  Đóng hồ sơ lưu trữ  ",
    );

    expect(locked.healthRecordStatus).toBe("LOCKED");
    expect(locked.healthRecordLockReason).toBe("Đóng hồ sơ lưu trữ");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/admin/patient-accounts/BN-26-0001/health-record/lock",
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({ reason: "Đóng hồ sơ lưu trữ" }),
    );
  });
});

describe("buildStaffUpdatePayload", () => {
  it("returns null when no field changed even if department order differs", () => {
    const patch = buildStaffUpdatePayload(SAMPLE_STAFF, {
      fullName: "BS. Nguyễn Văn Minh",
      dateOfBirth: "1988-05-10",
      gender: "MALE",
      address: "123 Nguyễn Văn Cừ, Q.5, TP.HCM",
      phoneNumber: "",
      citizenId: "",
      clearCitizenId: false,
      departmentCodes: ["DEP_EMERGENCY", "DEP_OUTPATIENT"],
    });

    expect(patch).toBeNull();
  });

  it("includes only modified fields and handles clearing citizenId", () => {
    const patch = buildStaffUpdatePayload(SAMPLE_STAFF, {
      fullName: "BS. Nguyễn Văn Minh",
      dateOfBirth: "1988-05-10",
      gender: "MALE",
      address: "789 Trần Hưng Đạo, Q.1, TP.HCM",
      phoneNumber: "0988777666",
      citizenId: "",
      clearCitizenId: true,
      departmentCodes: ["DEP_OUTPATIENT"],
    });

    expect(patch).toEqual({
      address: "789 Trần Hưng Đạo, Q.1, TP.HCM",
      phoneNumber: "0988777666",
      citizenId: "",
      departmentCodes: ["DEP_OUTPATIENT"],
    });
  });

  it("omits departmentCodes when editing an ADMIN profile with empty departments", () => {
    const adminAccount: StaffAccountResponse = {
      ...SAMPLE_STAFF,
      staffId: "stf_admin_001",
      role: "ADMIN",
      departmentCodes: [],
    };
    const patch = buildStaffUpdatePayload(adminAccount, {
      fullName: "Quản trị viên Hệ thống (mới)",
      dateOfBirth: adminAccount.dateOfBirth,
      gender: adminAccount.gender,
      address: adminAccount.address,
      phoneNumber: "",
      citizenId: "",
      clearCitizenId: false,
      departmentCodes: [],
    });

    expect(patch).toEqual({
      fullName: "Quản trị viên Hệ thống (mới)",
    });
  });
});

