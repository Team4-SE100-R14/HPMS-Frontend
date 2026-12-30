import { afterEach, describe, expect, it, vi } from "vitest";
import type { SignTransferRequest } from "@/types/transfer";
import { httpClient } from "./httpClient";
import {
  getEscortTitleLabel,
  getTransferReasonLabel,
  getTransferValidityLabel,
  getTransportLabel,
  transferService,
  validateSignTransferRequest,
} from "./transferService";

function makeValidPayload(
  overrides: Partial<SignTransferRequest> = {},
): SignTransferRequest {
  return {
    destinationName: "Bệnh viện Chợ Rẫy",
    destinationAddress: "201B Nguyễn Chí Thanh",
    urgency: "NON_EMERGENCY",
    reason: "PROFESSIONAL_LEVEL",
    conditionAtTransfer: "Bệnh nhân tỉnh, tiếp xúc tốt, đau ngực nhẹ.",
    treatmentPlan: "Chuyển tuyến trên chuyên khoa tim mạch can thiệp.",
    proceduresPerformed: "Đo điện tim",
    transport: "AMBULANCE",
    explainedTo: "Nguyễn Thị Hoa",
    insuranceNoticeConfirmed: true,
    insuranceValidity: "TEN_WORKING_DAYS",
    ...overrides,
  };
}

describe("transferService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps known enum labels and falls back to raw value for unknown codes", () => {
    expect(getTransferReasonLabel("BEYOND_CAPABILITY")).toBe(
      "Vượt khả năng điều trị",
    );
    expect(getTransferReasonLabel("OTHER")).toBe("OTHER");
    expect(getTransportLabel("AMBULANCE")).toBe("Xe cứu thương");
    expect(getTransportLabel("HELI")).toBe("HELI");
    expect(getEscortTitleLabel("NURSE")).toBe("Điều dưỡng");
    expect(getEscortTitleLabel("INTERN")).toBe("INTERN");
    expect(getTransferValidityLabel("ONE_YEAR")).toBe("1 năm");
    expect(getTransferValidityLabel("CUSTOM")).toBe("CUSTOM");
  });

  it("validates base, beyond-capability, patient-request, and emergency transfer rules", () => {
    expect(validateSignTransferRequest(makeValidPayload(), true)).toEqual({});

    const emptyErrors = validateSignTransferRequest(
      makeValidPayload({
        destinationName: "  ",
        conditionAtTransfer: "ngắn",
        treatmentPlan: "ngắn",
        explainedTo: "",
        reason: "BEYOND_CAPABILITY",
        consultationOpinion: "ngắn",
      }),
      true,
    );
    expect(emptyErrors.destinationName).toBeTruthy();
    expect(emptyErrors.conditionAtTransfer).toBeTruthy();
    expect(emptyErrors.treatmentPlan).toBeTruthy();
    expect(emptyErrors.explainedTo).toBeTruthy();
    expect(emptyErrors.consultationOpinion).toBeTruthy();

    const patientReqErrors = validateSignTransferRequest(
      makeValidPayload({
        reason: "PATIENT_REQUEST",
        requestedBy: "",
        insuranceNoticeConfirmed: false,
      }),
      true,
    );
    expect(patientReqErrors.requestedBy).toBeTruthy();
    expect(patientReqErrors.insuranceNoticeConfirmed).toBeTruthy();

    const emergencyErrors = validateSignTransferRequest(
      makeValidPayload({
        urgency: "EMERGENCY",
        destinationContact: { fullName: "", phone: "abc" },
        escort: { fullName: "", title: "NURSE", qualification: "" },
      }),
      false,
    );
    expect(emergencyErrors.destinationContact).toBeTruthy();
    expect(emergencyErrors.escort).toBeTruthy();
  });

  it("calls all hospital transfer endpoints with encoded IDs and headers", async () => {
    const getSpy = vi.spyOn(httpClient, "get").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({} as never);

    await transferService.prepareDraft(" PK-26-0001 ");
    expect(getSpy).toHaveBeenCalledWith(
      "/v1/encounters/PK-26-0001/transfers/draft",
      { signal: undefined },
    );

    await transferService.listByEncounter("PK-26-0001");
    expect(getSpy).toHaveBeenCalledWith("/v1/encounters/PK-26-0001/transfers", {
      signal: undefined,
    });

    const payload = makeValidPayload();
    await transferService.signTransfer("PK-26-0001", payload, "idem-key-12345678");
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/encounters/PK-26-0001/transfers",
      payload,
      { headers: { "Idempotency-Key": "idem-key-12345678" } },
    );

    await transferService.viewTransfer("CV-26-0001");
    expect(getSpy).toHaveBeenCalledWith("/v1/hospital-transfers/CV-26-0001", {
      signal: undefined,
    });

    await transferService.cancelTransfer("CV-26-0001", {
      reason: "  Bệnh nhân ổn định  ",
    });
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/hospital-transfers/CV-26-0001/cancel",
      { reason: "Bệnh nhân ổn định" },
    );

    const departure = {
      formHandedOver: true as const,
      equipmentConfirmed: true,
      finalCondition: "Ổn định trước khi lên xe",
    };
    await transferService.confirmDeparture("CV-26-0001", departure);
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/hospital-transfers/CV-26-0001/departure",
      departure,
    );
  });
});
