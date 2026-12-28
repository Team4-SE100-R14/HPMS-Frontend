import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatPatientGender,
  patientIntakeService,
  validatePatientRegistration,
  validatePatientSearch,
} from "./patientIntakeService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeReceptionistJwt(sub = "usr_receptionist_001"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "RECEPTIONIST",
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

describe("patientIntakeService validation helpers", () => {
  it("validates single-criterion patient search payloads without URL leakage", () => {
    expect(
      validatePatientSearch(
        "cccd",
        {
          cccd: "079456789123",
          phone: "",
          fullName: "",
          dateOfBirth: "",
        },
        "2026-12-10",
      ),
    ).toEqual({
      request: { citizenId: "079456789123" },
    });

    expect(
      validatePatientSearch(
        "phone",
        {
          cccd: "",
          phone: "090123456",
          fullName: "",
          dateOfBirth: "",
        },
        "2026-12-10",
      ).error,
    ).toContain("10 chữ số");

    expect(
      validatePatientSearch(
        "name_dob",
        {
          cccd: "",
          phone: "",
          fullName: "  Nguyễn   Văn An ",
          dateOfBirth: "1990-05-01",
        },
        "2026-12-10",
      ),
    ).toEqual({
      request: { fullName: "Nguyễn Văn An", dateOfBirth: "1990-05-01" },
    });

    expect(
      validatePatientSearch(
        "name_dob",
        {
          cccd: "",
          phone: "",
          fullName: "  Nguyễn   Văn ",
          dateOfBirth: "",
        },
        "2026-12-10",
      ),
    ).toEqual({
      request: { fullName: "Nguyễn Văn" },
    });

    expect(
      validatePatientSearch(
        "name_dob",
        {
          cccd: "",
          phone: "",
          fullName: "A",
          dateOfBirth: "",
        },
        "2026-12-10",
      ).error,
    ).toContain("ít nhất 2 ký tự");
  });

  it("validates patient registration fields, requires CCCD, and normalizes optional blanks to null", () => {
    const valid = validatePatientRegistration(
      {
        fullName: "Nguyễn Văn An",
        dateOfBirth: "1992-03-15",
        gender: "MALE",
        phoneNumber: "0901234567",
        emergencyContactName: "Nguyễn Thị Lan",
        emergencyContactPhone: "0912345678",
        citizenId: "079092000123",
        healthInsuranceNumber: "",
        address: "   ",
      },
      "2026-12-10",
    );

    expect(valid.errors).toEqual({});
    expect(valid.payload).toEqual({
      fullName: "Nguyễn Văn An",
      dateOfBirth: "1992-03-15",
      gender: "MALE",
      phoneNumber: "0901234567",
      emergencyContactName: "Nguyễn Thị Lan",
      emergencyContactPhone: "0912345678",
      citizenId: "079092000123",
      healthInsuranceNumber: null,
      address: null,
    });

    const missingCccd = validatePatientRegistration(
      {
        fullName: "Nguyễn Văn An",
        dateOfBirth: "1992-03-15",
        gender: "MALE",
        phoneNumber: "0901234567",
        emergencyContactName: "Nguyễn Thị Lan",
        emergencyContactPhone: "0912345678",
        citizenId: "",
        healthInsuranceNumber: "",
        address: "",
      },
      "2026-12-10",
    );
    expect(missingCccd.payload).toBeUndefined();
    expect(missingCccd.errors.citizenId).toContain("không được để trống");

    const invalid = validatePatientRegistration(
      {
        fullName: "A",
        dateOfBirth: "2026-12-10",
        gender: "MALE",
        phoneNumber: "123",
        emergencyContactName: "",
        emergencyContactPhone: "0912",
        citizenId: "12345",
        healthInsuranceNumber: "bad!",
        address: "",
      },
      "2026-12-10",
    );

    expect(invalid.payload).toBeUndefined();
    expect(invalid.errors.fullName).toBeTruthy();
    expect(invalid.errors.dateOfBirth).toBeTruthy();
    expect(invalid.errors.phoneNumber).toBeTruthy();
    expect(invalid.errors.emergencyContactName).toBeTruthy();
    expect(invalid.errors.emergencyContactPhone).toBeTruthy();
    expect(invalid.errors.citizenId).toBeTruthy();
    expect(invalid.errors.healthInsuranceNumber).toBeTruthy();
  });

  it("formats BE gender enums into Vietnamese labels", () => {
    expect(formatPatientGender("MALE")).toBe("Nam");
    expect(formatPatientGender("FEMALE")).toBe("Nữ");
    expect(formatPatientGender("OTHER")).toBe("Khác");
    expect(formatPatientGender(null)).toBe("—");
  });
});

describe("patientIntakeService HTTP endpoints", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeReceptionistJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("sends PII in POST body when searching patients", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: 200,
        success: true,
        data: [
          {
            patientId: "BN-26-0004",
            healthRecordId: "HSSK-26-0004",
            fullName: "Nguyen Kiem Thu Hai",
            dateOfBirth: "1995-02-10",
            gender: "FEMALE",
            citizenIdMasked: "079******123",
            phoneNumberMasked: "090****567",
            registrationDate: "2026-12-01",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const results = await patientIntakeService.searchPatients({
      citizenId: "079123456123",
    });

    expect(results).toHaveLength(1);
    expect(results[0]?.patientId).toBe("BN-26-0004");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/patients/search");
    expect(url).not.toContain("079123456123");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      citizenId: "079123456123",
    });
  });

  it("fetches masked patient detail and unmasks audited PII fields", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            patientId: "BN-26-0004",
            healthRecordId: "HSSK-26-0004",
            fullName: "Nguyen Kiem Thu Hai",
            dateOfBirth: "1995-02-10",
            gender: "FEMALE",
            citizenIdMasked: "079******123",
            phoneNumberMasked: "090****567",
            emergencyContactName: "Tran Van Nam",
            emergencyContactPhoneMasked: "091****888",
            registrationDate: "2026-12-01",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            attribute: "CITIZEN_ID",
            value: "079123456123",
            displaySeconds: 30,
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const detail = await patientIntakeService.getPatientDetail("BN-26-0004");
    expect(detail.emergencyContactPhoneMasked).toBe("091****888");

    const revealed = await patientIntakeService.unmaskPatientField(
      "BN-26-0004",
      "CITIZEN_ID",
    );
    expect(revealed).toEqual({
      attribute: "CITIZEN_ID",
      value: "079123456123",
      displaySeconds: 30,
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/patients/BN-26-0004");
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "/api/v1/patients/BN-26-0004/unmask",
    );
  });

  it("registers a new patient and returns shared-phone warning flag", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          status: 201,
          success: true,
          data: {
            patient: {
              patientId: "BN-26-0099",
              healthRecordId: "HSSK-26-0099",
              fullName: "Trần Thị Hoa",
              dateOfBirth: "1998-06-20",
              gender: "FEMALE",
              citizenIdMasked: "079******123",
              phoneNumberMasked: "090****111",
              registrationDate: "2026-12-10",
            },
            phoneSharedWithOtherPatient: true,
          },
        },
        201,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await patientIntakeService.registerPatient({
      fullName: "Trần Thị Hoa",
      dateOfBirth: "1998-06-20",
      gender: "FEMALE",
      phoneNumber: "0909000111",
      emergencyContactName: "Trần Văn Minh",
      emergencyContactPhone: "0919000222",
      citizenId: "079198000123",
      healthInsuranceNumber: null,
      address: null,
    });

    expect(res.phoneSharedWithOtherPatient).toBe(true);
    expect(res.patient.patientId).toBe("BN-26-0099");
  });
});
