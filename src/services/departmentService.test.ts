import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminBedResponse, DepartmentResponse } from "@/types/department";
import {
  getDepartmentName,
  mergeAssignedDepartments,
  registerDepartmentNames,
  resetDepartmentNamesForTests,
} from "@/utils/departments";
import { ApiError } from "./apiError";
import {
  buildDepartmentUpdatePayload,
  departmentService,
  getBedCreationBlockReason,
  getDeleteBlockers,
  isHasBedsToggleLocked,
  normalizeDepartment,
  validateBedForm,
  validateDepartmentForm,
} from "./departmentService";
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

const SAMPLE_CARDIO: DepartmentResponse = {
  departmentCode: "DEP_CARDIO",
  departmentName: "Khoa Tim mạch",
  departmentType: "INPATIENT",
  hasBeds: true,
  isActive: true,
  staffCount: 4,
  bedCount: 10,
};

const SAMPLE_BED: AdminBedResponse = {
  bedId: "Bed-401A",
  roomNumber: "401",
  departmentCode: "DEP_CARDIO",
  departmentName: "Khoa Tim mạch",
  bedStatus: "AVAILABLE",
  createdAt: "2026-12-23T04:00:00Z",
  updatedAt: "2026-12-23T04:00:00Z",
};

describe("departmentService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    resetDepartmentNamesForTests();
    setSession(makeAdminJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetTokenStoreForTests();
    resetDepartmentNamesForTests();
  });

  it("lists shared staff departments with default activeOnly=true and normalizes active/isActive", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: 200,
        success: true,
        data: [
          {
            departmentCode: "DEP_CARDIO",
            departmentName: "Khoa Tim mạch",
            departmentType: "INPATIENT",
            hasBeds: true,
            active: true,
            staffCount: 4,
            bedCount: 10,
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const items = await departmentService.listDepartments({
      hasBeds: true,
      q: "  tim  ",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("GET");
    const parsed = new URL(url, "http://localhost");
    expect(parsed.pathname).toBe("/api/v1/departments");
    expect(parsed.searchParams.get("activeOnly")).toBe("true");
    expect(parsed.searchParams.get("hasBeds")).toBe("true");
    expect(parsed.searchParams.get("q")).toBe("tim");
    expect(items).toEqual([SAMPLE_CARDIO]);
  });

  it("lists admin departments with default activeOnly=false and optional filters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ status: 200, success: true, data: [SAMPLE_CARDIO] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const items = await departmentService.listAdminDepartments({
      type: "INPATIENT",
    });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url, "http://localhost");
    expect(parsed.pathname).toBe("/api/v1/admin/departments");
    expect(parsed.searchParams.get("activeOnly")).toBe("false");
    expect(parsed.searchParams.get("type")).toBe("INPATIENT");
    expect(items).toHaveLength(1);
  });

  it("creates, updates, and deletes departments with normalized codes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 201, success: true, data: SAMPLE_CARDIO }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: SAMPLE_CARDIO }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: null }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const created = await departmentService.createDepartment({
      departmentCode: " dep_cardio ",
      departmentName: "  Khoa Tim mạch  ",
      departmentType: "INPATIENT",
      hasBeds: true,
    });
    expect(created.departmentCode).toBe("DEP_CARDIO");
    const [, createInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(createInit.body))).toEqual({
      departmentCode: "DEP_CARDIO",
      departmentName: "Khoa Tim mạch",
      departmentType: "INPATIENT",
      hasBeds: true,
    });

    await departmentService.updateDepartment("DEP_CARDIO", { hasBeds: true });
    const [patchUrl, patchInit] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(patchInit.method).toBe("PATCH");
    expect(new URL(patchUrl, "http://localhost").pathname).toBe(
      "/api/v1/admin/departments/DEP_CARDIO",
    );

    await departmentService.deleteDepartment("DEP_CARDIO");
    const [delUrl, delInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(delInit.method).toBe("DELETE");
    expect(new URL(delUrl, "http://localhost").pathname).toBe(
      "/api/v1/admin/departments/DEP_CARDIO",
    );
  });

  it("lists and creates admin beds and surfaces DEP_007 errors cleanly", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: [SAMPLE_BED] }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 201, success: true, data: SAMPLE_BED }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 422,
            success: false,
            errorCode: "DEP_007",
            message: "",
          },
          422,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const beds = await departmentService.listBeds("DEP_CARDIO");
    expect(beds).toEqual([SAMPLE_BED]);

    const added = await departmentService.createBed({
      bedId: " Bed-401A ",
      roomNumber: " 401 ",
      departmentCode: " DEP_CARDIO ",
    });
    expect(added.bedId).toBe("Bed-401A");

    await expect(
      departmentService.createBed({
        bedId: "Bed-LAB1",
        roomNumber: "L01",
        departmentCode: "DEP_LABORATORY",
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.errorCode === "DEP_007" &&
        err.message.includes("quản lý giường bệnh"),
    );
  });

  it("validates forms, update diffs, bed/delete guards, and dynamic department names", () => {
    expect(
      validateDepartmentForm(
        {
          departmentCode: "A",
          departmentName: "   ",
          departmentType: "INVALID",
          hasBeds: false,
          isActive: true,
        },
        "create",
      ),
    ).toMatchObject({
      departmentCode: expect.any(String),
      departmentName: expect.any(String),
      departmentType: expect.any(String),
    });

    expect(
      validateBedForm({ bedId: "bad id!", roomNumber: "" }),
    ).toMatchObject({
      bedId: expect.any(String),
      roomNumber: expect.any(String),
    });

    expect(
      buildDepartmentUpdatePayload(SAMPLE_CARDIO, {
        departmentCode: SAMPLE_CARDIO.departmentCode,
        departmentName: SAMPLE_CARDIO.departmentName,
        departmentType: SAMPLE_CARDIO.departmentType,
        hasBeds: SAMPLE_CARDIO.hasBeds,
        isActive: SAMPLE_CARDIO.isActive,
      }),
    ).toBeNull();

    expect(
      buildDepartmentUpdatePayload(SAMPLE_CARDIO, {
        departmentCode: SAMPLE_CARDIO.departmentCode,
        departmentName: "Khoa Tim mạch - Hồi sức",
        departmentType: SAMPLE_CARDIO.departmentType,
        hasBeds: SAMPLE_CARDIO.hasBeds,
        isActive: SAMPLE_CARDIO.isActive,
      }),
    ).toEqual({ departmentName: "Khoa Tim mạch - Hồi sức" });

    expect(getBedCreationBlockReason({ hasBeds: false, isActive: true })).toContain(
      "quản lý giường bệnh",
    );
    expect(getBedCreationBlockReason({ hasBeds: true, isActive: false })).toContain(
      "ngừng hoạt động",
    );
    expect(getBedCreationBlockReason({ hasBeds: true, isActive: true })).toBeNull();

    expect(isHasBedsToggleLocked({ hasBeds: true, bedCount: 3 })).toBe(true);
    expect(isHasBedsToggleLocked({ hasBeds: true, bedCount: 0 })).toBe(false);

    expect(getDeleteBlockers({ staffCount: 2, bedCount: 5 })).toEqual([
      "2 nhân viên",
      "5 giường bệnh",
    ]);
    expect(getDeleteBlockers({ staffCount: 0, bedCount: 0 })).toEqual([]);

    expect(normalizeDepartment({ departmentCode: "DEP_X" }).isActive).toBe(true);

    registerDepartmentNames([SAMPLE_CARDIO]);
    expect(getDepartmentName("DEP_CARDIO")).toBe("Khoa Tim mạch");
    expect(
      mergeAssignedDepartments([], ["DEP_CARDIO"]).map((item) => item.name),
    ).toEqual(["Khoa Tim mạch"]);
  });

  it("uploads Excel file for bulk bed import and downloads template blob", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            departmentCode: "DEP_CARDIO",
            departmentName: "Khoa Tim mạch",
            totalRows: 2,
            createdCount: 1,
            failedCount: 1,
            createdBeds: [SAMPLE_BED],
            errors: [
              {
                rowNumber: 3,
                bedId: "Bed-401A",
                roomNumber: "401",
                message: "Mã giường bệnh bị trùng lặp trong tệp tải lên.",
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([80, 75, 3, 4]), {
          status: 200,
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const file = new File(["test"], "beds.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const imported = await departmentService.importBedsFromFile(
      "DEP_CARDIO",
      file,
    );
    expect(imported.createdCount).toBe(1);
    expect(imported.failedCount).toBe(1);
    const [importUrl, importInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(new URL(importUrl, "http://localhost").pathname).toBe(
      "/api/v1/admin/beds/import",
    );
    expect(importInit.method).toBe("POST");
    expect(importInit.body).toBeInstanceOf(FormData);

    const blob = await departmentService.downloadBedImportTemplate();
    expect(blob.size).toBe(4);
    const [tplUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new URL(tplUrl, "http://localhost").pathname).toBe(
      "/api/v1/admin/beds/import-template",
    );
  });
});
