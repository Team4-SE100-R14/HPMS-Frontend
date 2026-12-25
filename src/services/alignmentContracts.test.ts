import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import { formatPortalStatus } from "./patientPortalService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";
import {
  transferService,
  validateSignTransferRequest,
} from "./transferService";
import {
  shouldOmitAuthForWorkstationCall,
  subscribeWorkstationLock,
  workstationLockService,
} from "./workstationLockService";
import { httpClient } from "./httpClient";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeStaffJwt(expOffsetSec = 900): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: "usr_doctor_001",
      role: "DOCTOR",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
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

describe("BE PR #43/#45/#47 alignment contracts", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeStaffJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetTokenStoreForTests();
  });

  it("validates emergency, BEYOND_CAPABILITY, and PATIENT_REQUEST transfer rules", () => {
    const errors = validateSignTransferRequest(
      {
        destinationName: "BV Chợ Rẫy",
        urgency: "EMERGENCY",
        reason: "BEYOND_CAPABILITY",
        conditionAtTransfer: "Quá ngắn",
        treatmentPlan: "Theo dõi và xử trí chuyên sâu tại tuyến trên.",
        transport: "AMBULANCE",
        explainedTo: "Nguyễn Văn A",
      },
      true,
    );
    expect(errors.conditionAtTransfer).toBeTruthy();
    expect(errors.consultationOpinion).toBeTruthy();
    expect(errors.destinationContact).toBeTruthy();
    expect(errors.escort).toBeTruthy();

    const selfRequestErrors = validateSignTransferRequest(
      {
        destinationName: "BV Đại học Y Dược",
        urgency: "NON_EMERGENCY",
        reason: "PATIENT_REQUEST",
        conditionAtTransfer: "Tỉnh táo, sinh hiệu ổn định trước chuyển.",
        treatmentPlan: "Tiếp tục điều trị ngoại trú theo tuyến bệnh nhân chọn.",
        transport: "PRIVATE_VEHICLE",
        explainedTo: "Nguyễn Văn A",
        insuranceNoticeConfirmed: false,
      },
      true,
    );
    expect(selfRequestErrors.requestedBy).toBeTruthy();
    expect(selfRequestErrors.insuranceNoticeConfirmed).toBeTruthy();
  });

  it("sends Idempotency-Key when signing transfer and maps TRF_006 errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: {
              transferId: "CV-26-0001",
              encounterId: "PK-26-0100",
              status: "ISSUED",
              destinationName: "BV Chợ Rẫy",
              urgency: "NON_EMERGENCY",
              reason: "PROFESSIONAL_LEVEL",
              signedAt: "2026-12-24T08:00:00Z",
              validUntil: "2027-01-07",
              cancelReason: null,
              cancelledAt: null,
              departedAt: null,
            },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 422, success: false, errorCode: "TRF_006", message: "" },
          422,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const signed = await transferService.signTransfer(
      "PK-26-0100",
      {
        destinationName: "BV Chợ Rẫy",
        urgency: "NON_EMERGENCY",
        reason: "PROFESSIONAL_LEVEL",
        conditionAtTransfer: "Tỉnh táo, sinh hiệu ổn định trước chuyển.",
        treatmentPlan: "Tiếp tục điều trị theo tuyến chuyên môn.",
        transport: "PRIVATE_VEHICLE",
        explainedTo: "Nguyễn Văn A",
      },
      "trf-idem-key-123456",
    );
    expect(signed.transferId).toBe("CV-26-0001");
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe(
      "trf-idem-key-123456",
    );

    await expect(
      httpClient.post("/v1/encounters/PK-26-0100/sign-off", {}),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.errorCode === "TRF_006" &&
        err.message.includes("phiếu chuyển viện"),
    );
  });

  it("omits Authorization header on expired token for workstation cookie calls and notifies lock on AUTH_014", async () => {
    const expiredToken = makeStaffJwt(-60);
    setSession(expiredToken);
    expect(shouldOmitAuthForWorkstationCall()).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            locked: true,
            failedAttempts: 1,
            maxAttempts: 5,
            inactivityTimeoutSeconds: 900,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 423, success: false, errorCode: "AUTH_014", message: "" },
          423,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await workstationLockService.status();
    const [, statusInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(
      (statusInit.headers as Record<string, string>).Authorization,
    ).toBeUndefined();

    const lockEvents: boolean[] = [];
    const unsubscribe = subscribeWorkstationLock((isLocked) => {
      lockEvents.push(isLocked);
    });

    await expect(httpClient.get("/v1/encounters/mine")).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.errorCode === "AUTH_014" &&
        err.message.includes("Máy trạm đang bị khóa"),
    );
    expect(lockEvents).toEqual([true]);
    unsubscribe();
  });

  it("formats AUTO_LOCKED status cleanly in Vietnamese for patient portal", () => {
    expect(formatPortalStatus("AUTO_LOCKED")).toBe("Kết thúc do quá 24 giờ");
  });
});
