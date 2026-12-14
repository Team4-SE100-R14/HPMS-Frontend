import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyPortalTabFetchError,
  applyPortalTabFetchSuccess,
  applyPortalTabPageChange,
  applyPortalTabRefresh,
  createInitialPortalTabSlice,
  formatParaclinicalServiceType,
  formatPortalDate,
  formatPortalDateTime,
  formatPortalFileSize,
  formatPortalGender,
  formatPortalStatus,
  getAllergySeverityMeta,
  getUnmaskableProfileAttributes,
  isSafePortalDownloadUrl,
  patientPortalService,
} from "./patientPortalService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makePatientJwt(sub = "USR-PAT-1"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "PATIENT",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("patientPortalService", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makePatientJwt());
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetTokenStoreForTests();
    vi.restoreAllMocks();
  });

  it("loads patient profile from GET /v1/patient/profile with bearer auth", async () => {

    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        timestamp: "2026-12-14T10:00:00Z",
        status: 200,
        success: true,
        data: {
          patientCode: "BN-26-0011",
          healthRecordId: "HSSK-26-0011",
          fullName: "Lê Minh Tâm",
          dateOfBirth: "1992-04-20",
          gender: "FEMALE",
          address: "Quận 1, TP.HCM",
          citizenIdMasked: "079******789",
          phoneNumberMasked: "090****123",
          emergencyContact: {
            name: "Lê Minh Tuấn",
            phoneMasked: "091****456",
          },
          healthInsuranceNumber: "DN4791234567890",
          registrationDate: "2026-01-10",
          allergies: [],
          chronicConditions: [],
        },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const profile = await patientPortalService.getProfile();
    expect(profile.patientCode).toBe("BN-26-0011");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/v1/patient/profile");
    expect((init.headers as Record<string, string>).Authorization).toMatch(
      /^Bearer .+/,
    );
  });

  it("deduplicates and posts unmask attributes to POST /v1/patient/profile/unmask", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        timestamp: "2026-12-14T10:00:00Z",
        status: 200,
        success: true,
        data: {
          values: {
            CITIZEN_ID: "079092000789",
            PHONE_NUMBER: "0901112123",
          },
        },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await patientPortalService.unmaskOwnPii([
      "CITIZEN_ID",
      "CITIZEN_ID",
      "PHONE_NUMBER",
    ]);
    expect(result.values.CITIZEN_ID).toBe("079092000789");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/v1/patient/profile/unmask");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      attributes: ["CITIZEN_ID", "PHONE_NUMBER"],
    });
  });

  it("loads paginated encounters, inpatient records, medications, and paraclinical results", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: [
            {
              encounterId: "PK-26-001",
              examDate: "2026-12-10",
              status: "COMPLETED",
              doctorName: "BS. A",
              departmentName: "Nội tổng hợp",
              diagnosis: { icd10Code: "J06", diseaseName: "Viêm đường hô hấp" },
            },
          ],
          pagination: {
            page: 1,
            size: 5,
            totalElements: 6,
            totalPages: 2,
            hasNext: false,
            hasPrevious: true,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: [],
          pagination: {
            page: 0,
            size: 10,
            totalElements: 0,
            totalPages: 0,
            hasNext: false,
            hasPrevious: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: [
            {
              medicationName: "Paracetamol",
              activeIngredient: "Acetaminophen",
              strength: "500mg",
              usageFrequency: "2 lần/ngày",
              dosageInstructions: "Uống sau ăn",
              administrationRoute: "Uống",
              quantity: 10,
              unit: "Viên",
              durationDays: 5,
              startDate: "2026-12-10",
              endDate: "2026-12-14",
              daysLeft: 0,
              status: "ACTIVE",
              prescriptionCode: "DT-26-009",
              encounterId: "PK-26-001",
              doctorName: "BS. A",
            },
          ],
          pagination: null,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: [
            {
              detailId: "CT-1",
              orderId: "CLS-1",
              serviceName: "Công thức máu",
              serviceType: "LABORATORY",
              completedAt: "2026-12-10",
              status: "COMPLETED",
              encounterId: "PK-26-001",
              attachmentCount: 1,
            },
          ],
          pagination: null,
        }),
      );

    globalThis.fetch = fetchMock as typeof fetch;

    const encounters = await patientPortalService.listEncounters({
      page: 1,
      size: 5,
    });
    expect(encounters.items).toHaveLength(1);
    expect(encounters.meta.hasPrevious).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/v1/patient/encounters?page=1&size=5",
    );

    const inpatient = await patientPortalService.listInpatientRecords();
    expect(inpatient.items).toEqual([]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/v1/patient/inpatient-records?page=0&size=10",
    );

    const meds = await patientPortalService.listCurrentMedications();
    expect(meds.items[0]?.daysLeft).toBe(0);
    expect(meds.meta.totalElements).toBe(1);
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain(
      "/v1/patient/medications/current?page=0&size=10",
    );

    const results = await patientPortalService.listParaclinicalResults();
    expect(results.items[0]?.detailId).toBe("CT-1");
    expect(String(fetchMock.mock.calls[3]?.[0])).toContain(
      "/v1/patient/paraclinical-results?page=0&size=10",
    );
  });

  it("URL-encodes IDs for encounter detail, result detail, and attachment download URL", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: {
            encounterId: "PK/26/1",
            examDate: "2026-12-10",
            completedAt: null,
            status: "COMPLETED",
            doctor: null,
            diagnosis: null,
            conclusion: null,
            doctorInstructions: null,
            prescriptions: [],
            paraclinicalResults: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: {
            detailId: "CT/1",
            orderId: "CLS-1",
            serviceName: "X-Quang ngực",
            serviceType: "IMAGING",
            completedAt: null,
            status: "COMPLETED",
            encounterId: "PK-1",
            orderedBy: "BS. A",
            quantitativeResult: null,
            qualitativeConclusion: "Bình thường",
            attachments: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          timestamp: "2026-12-14T10:00:00Z",
          status: 200,
          success: true,
          data: {
            url: "https://storage.example.com/signed.pdf",
            fileName: "result.pdf",
            mimeType: "application/pdf",
            expiresInSeconds: 300,
          },
        }),
      );

    globalThis.fetch = fetchMock as typeof fetch;

    await patientPortalService.getEncounterDetail("PK/26/1");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/v1/patient/encounters/PK%2F26%2F1",
    );

    await patientPortalService.getParaclinicalResultDetail("CT/1");
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/v1/patient/paraclinical-results/CT%2F1",
    );

    const download = await patientPortalService.getAttachmentDownloadUrl(
      "CT/1",
      "ATT/9",
    );
    expect(download.url).toBe("https://storage.example.com/signed.pdf");
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain(
      "/v1/patient/paraclinical-results/CT%2F1/attachments/ATT%2F9/download-url",
    );
  });

  it("formats dates, file sizes, enums, unmaskable attributes, and checks URL safety", () => {
    expect(formatPortalDate("2026-04-09")).toBe("09/04/2026");
    expect(formatPortalDate(null)).toBe("—");
    expect(formatPortalDateTime("2026-12-14T10:30:00Z")).toContain("/2026");
    expect(formatPortalFileSize(512)).toBe("512 B");
    expect(formatPortalFileSize(2048)).toBe("2.0 KB");
    expect(formatPortalFileSize(2 * 1024 * 1024)).toBe("2.00 MB");
    expect(formatPortalGender("MALE")).toBe("Nam");
    expect(formatParaclinicalServiceType("IMAGING")).toBe("Chẩn đoán hình ảnh");
    expect(formatPortalStatus("DISCHARGED")).toBe("Đã xuất viện");
    expect(getAllergySeverityMeta("ANAPHYLAXIS").label).toBe("Sốc phản vệ");

    expect(isSafePortalDownloadUrl("https://files.hospital.vn/a.pdf")).toBe(
      true,
    );
    expect(isSafePortalDownloadUrl("javascript:alert(1)")).toBe(false);
    expect(isSafePortalDownloadUrl("data:text/html,<script>")).toBe(false);

    expect(
      getUnmaskableProfileAttributes({
        patientCode: "BN-1",
        healthRecordId: "HR-1",
        fullName: "Test",
        dateOfBirth: "1990-01-01",
        gender: "MALE",
        address: null,
        citizenIdMasked: "079***123",
        phoneNumberMasked: null,
        emergencyContact: { name: "N", phoneMasked: "091***888" },
        healthInsuranceNumber: null,
        registrationDate: "2026-01-01",
        allergies: [],
        chronicConditions: [],
      }),
    ).toEqual(["CITIZEN_ID", "EMERGENCY_CONTACT_PHONE"]);

    expect(formatPortalDate("2026-12-14T22:00:00Z")).toBe("15/12/2026");
    expect(isSafePortalDownloadUrl("  https://files.hospital.vn/a.pdf  ")).toBe(
      true,
    );
    expect(isSafePortalDownloadUrl("/relative/path.pdf")).toBe(false);
    expect(isSafePortalDownloadUrl("ftp://files.hospital.vn/a.pdf")).toBe(
      false,
    );
    expect(isSafePortalDownloadUrl(null)).toBe(false);
    expect(isSafePortalDownloadUrl("")).toBe(false);
  });

  it("clamps negative page/size, forwards AbortSignal, and handles pagination error recovery without deadlock", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        timestamp: "2026-12-14T10:00:00Z",
        status: 200,
        success: true,
        data: [],
        pagination: {
          page: 0,
          size: 1,
          totalElements: 0,
          totalPages: 0,
          hasNext: false,
          hasPrevious: false,
        },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await patientPortalService.listEncounters({
      page: -3,
      size: 0,
      signal: controller.signal,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/v1/patient/encounters?page=0&size=1");
    expect(init.signal).toBeInstanceOf(AbortSignal);

    const s0 = createInitialPortalTabSlice<{ id: string }>();
    const s1 = applyPortalTabFetchSuccess(s0, {
      items: [{ id: "A" }],
      meta: {
        page: 0,
        size: 1,
        totalElements: 2,
        totalPages: 2,
        hasNext: true,
        hasPrevious: false,
      },
    });
    const s2 = applyPortalTabPageChange(s1, 1);
    expect(s2.page).toBe(1);
    expect(s2.loading).toBe(true);
    expect(s2.nonce).toBe(1);

    const sFailed = applyPortalTabFetchError(s2, "Lỗi mạng tạm thời");
    expect(sFailed.loading).toBe(false);
    expect(sFailed.error).toBe("Lỗi mạng tạm thời");

    const sRetryViaPage = applyPortalTabPageChange(
      sFailed,
      (sFailed.meta?.page ?? 0) + 1,
    );
    expect(sRetryViaPage.page).toBe(1);
    expect(sRetryViaPage.nonce).toBe(2);
    expect(sRetryViaPage.loading).toBe(true);

    const sRefresh = applyPortalTabRefresh(sFailed);
    expect(sRefresh.nonce).toBe(2);
    expect(sRefresh.loading).toBe(true);
    expect(sRefresh.error).toBe("");
  });
});
