import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reportService } from "./reportService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeAdminJwt(): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: "usr-admin-1",
      role: "ADMIN",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function okEnvelope(data: unknown, pagination?: unknown) {
  return new Response(
    JSON.stringify({
      timestamp: "2026-12-14T10:00:00Z",
      status: 200,
      success: true,
      message: "Success",
      data,
      pagination: pagination ?? null,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("reportService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeAdminJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("calls GET /v1/reports/patient-volume with from, to, and mode", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okEnvelope({
        from: "2026-11-01",
        to: "2026-12-14",
        mode: "MONTH",
        generatedAt: "2026-12-14T10:00:00Z",
        empty: false,
        uniquePatients: 42,
        outpatientVisits: 38,
        inpatientAdmissions: 7,
        ageGroups: [],
        genders: [],
        outcomes: [],
        periods: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await reportService.getPatientVolume({
      from: "2026-11-01",
      to: "2026-12-14",
      mode: "MONTH",
    });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url, "http://localhost");
    expect(parsed.pathname).toBe("/api/v1/reports/patient-volume");
    expect(parsed.searchParams.get("from")).toBe("2026-11-01");
    expect(parsed.searchParams.get("to")).toBe("2026-12-14");
    expect(parsed.searchParams.get("mode")).toBe("MONTH");
    expect(result.uniquePatients).toBe(42);
  });

  it("calls GET /v1/reports/bed-capacity and /bed-capacity/history with server pagination", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okEnvelope({
          department: "ALL",
          snapshotAt: "2026-12-14T10:00:00Z",
          empty: false,
          totalBeds: 20,
          statusCounts: {
            available: 5,
            occupied: 12,
            pendingDisinfection: 2,
            maintenance: 1,
          },
          occupancyRate: 63.16,
          averageStayDays: null,
          stayRecords: 0,
          departments: [],
        }),
      )
      .mockResolvedValueOnce(
        okEnvelope(
          [
            {
              historyId: "bu_1",
              bedId: "G-101",
              roomNumber: "P101",
              departmentCode: "DEP_INPATIENT",
              inpatientId: "BA-26-0001",
              patientId: "BN-26-0001",
              startTime: "2026-12-10T08:00:00Z",
              endTime: null,
              releaseReason: null,
            },
          ],
          {
            page: 1,
            size: 20,
            totalElements: 21,
            totalPages: 2,
            hasNext: false,
            hasPrevious: true,
          },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const summary = await reportService.getBedCapacity("ALL");
    const history = await reportService.getBedUsageHistory({
      department: "DEP_INPATIENT",
      page: 1,
      size: 20,
    });

    const [sumUrl] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [histUrl] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new URL(sumUrl, "http://localhost").pathname).toBe(
      "/api/v1/reports/bed-capacity",
    );
    expect(new URL(sumUrl, "http://localhost").searchParams.get("department")).toBe(
      "ALL",
    );

    const parsedHist = new URL(histUrl, "http://localhost");
    expect(parsedHist.pathname).toBe("/api/v1/reports/bed-capacity/history");
    expect(parsedHist.searchParams.get("department")).toBe("DEP_INPATIENT");
    expect(parsedHist.searchParams.get("page")).toBe("1");
    expect(parsedHist.searchParams.get("size")).toBe("20");
    expect(summary.averageStayDays).toBeNull();
    expect(history.items).toHaveLength(1);
    expect(history.pagination.totalPages).toBe(2);
  });

  it("calls GET /v1/reports/icd-frequency and /medication-safety with optional filters", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okEnvelope({
          from: "2026-12-01",
          to: "2026-12-14",
          gender: "FEMALE",
          ageGroup: "AGE_40_59",
          top: 50,
          generatedAt: "2026-12-14T10:00:00Z",
          empty: false,
          validCases: 120,
          unmappedCases: 3,
          items: [],
        }),
      )
      .mockResolvedValueOnce(
        okEnvelope({
          from: "2026-12-01",
          to: "2026-12-14",
          severities: ["SEVERE", "MILD"],
          doctorId: "NV-BS-01",
          medication: "Warfarin",
          generatedAt: "2026-12-14T10:00:00Z",
          empty: false,
          lockedPrescriptions: 10,
          checkedPrescriptions: 9,
          missingCheckCount: 1,
          unreadableChecks: 0,
          warnings: { severe: 0, moderate: 2, mild: 1 },
          unverifiedInteractions: 0,
          overrideCount: 2,
          overridesWithoutReason: 0,
          unresolvedSevere: 0,
          overrides: [],
          topPairs: [],
          doctors: [],
          missingChecks: [],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await reportService.getIcdFrequency({
      from: "2026-12-01",
      to: "2026-12-14",
      gender: "FEMALE",
      ageGroup: "AGE_40_59",
      top: 50,
    });
    await reportService.getMedicationSafety({
      from: "2026-12-01",
      to: "2026-12-14",
      severity: ["SEVERE", "MILD"],
      doctorId: " NV-BS-01 ",
      medication: " Warfarin ",
    });

    const icdUrl = new URL(
      (fetchMock.mock.calls[0] as [string])[0],
      "http://localhost",
    );
    expect(icdUrl.pathname).toBe("/api/v1/reports/icd-frequency");
    expect(icdUrl.searchParams.get("gender")).toBe("FEMALE");
    expect(icdUrl.searchParams.get("ageGroup")).toBe("AGE_40_59");
    expect(icdUrl.searchParams.get("top")).toBe("50");

    const medUrl = new URL(
      (fetchMock.mock.calls[1] as [string])[0],
      "http://localhost",
    );
    expect(medUrl.pathname).toBe("/api/v1/reports/medication-safety");
    expect(medUrl.searchParams.getAll("severity")).toEqual(["SEVERE", "MILD"]);
    expect(medUrl.searchParams.get("doctorId")).toBe("NV-BS-01");
    expect(medUrl.searchParams.get("medication")).toBe("Warfarin");
  });

  it("posts to /v1/reports/{code}/export and reads filename + X-Report-SHA256", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Blob(["XLSX-BYTES"]), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition":
            'attachment; filename="UC-REPORT-01A_20261214-150000.xlsx"',
          "X-Report-SHA256": "deadbeef12345678",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const exported = await reportService.exportReport("UC-REPORT-01A", {
      format: "XLSX",
      from: "2026-12-01",
      to: "2026-12-14",
      mode: "MONTH",
      medication: "   ",
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/reports/UC-REPORT-01A/export");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      format: "XLSX",
      from: "2026-12-01",
      to: "2026-12-14",
      mode: "MONTH",
    });
    expect(exported.fileName).toBe("UC-REPORT-01A_20261214-150000.xlsx");
    expect(exported.sha256).toBe("deadbeef12345678");
  });

  it("calls GET /v1/reports/vital-trends with patientId, resolution, and optional parameters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okEnvelope({
        patientId: "BN-26-0001",
        resolution: "QUARTER",
        generatedAt: "2026-12-14T10:00:00Z",
        series: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await reportService.getVitalTrends({
      patientId: " BN-26-0001 ",
      resolution: "QUARTER",
      parameters: ["SPO2", "PULSE_RATE"],
    });

    const parsed = new URL(
      (fetchMock.mock.calls[0] as [string])[0],
      "http://localhost",
    );
    expect(parsed.pathname).toBe("/api/v1/reports/vital-trends");
    expect(parsed.searchParams.get("patientId")).toBe("BN-26-0001");
    expect(parsed.searchParams.get("resolution")).toBe("QUARTER");
    expect(parsed.searchParams.getAll("parameters")).toEqual([
      "SPO2",
      "PULSE_RATE",
    ]);
    expect(res.patientId).toBe("BN-26-0001");
  });
});

