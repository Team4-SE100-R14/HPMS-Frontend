import type {
  CancelTransferRequest,
  ConfirmDepartureRequest,
  EscortTitle,
  HospitalTransferResponse,
  SignTransferRequest,
  TransferDraftResponse,
  TransferReason,
  TransferSummaryResponse,
  TransferValidity,
  TransportMeans,
} from "@/types/transfer";
import { httpClient } from "./httpClient";
import { createIdempotencyKey } from "./idempotency";

const ENCOUNTERS_BASE = "/v1/encounters";
const TRANSFERS_BASE = "/v1/hospital-transfers";

export const TRANSFER_TEXT_MIN_LENGTH = 10;
export const TRANSFER_TEXT_MAX_LENGTH = 2000;
export const TRANSFER_CANCEL_REASON_MIN_LENGTH = 5;
export const TRANSFER_CANCEL_REASON_MAX_LENGTH = 255;
export const TRANSFER_PHONE_PATTERN = /^\+?[0-9][0-9 .()-]{6,18}$/;

export const TRANSFER_REASON_OPTIONS: ReadonlyArray<{
  value: TransferReason;
  label: string;
}> = [
  { value: "PROFESSIONAL_LEVEL", label: "Phù hợp tuyến chuyên môn" },
  { value: "BEYOND_CAPABILITY", label: "Vượt khả năng điều trị" },
  { value: "PATIENT_REQUEST", label: "Người bệnh / người nhà tự yêu cầu" },
];

export const TRANSPORT_OPTIONS: ReadonlyArray<{
  value: TransportMeans;
  label: string;
}> = [
  { value: "AMBULANCE", label: "Xe cứu thương" },
  { value: "PRIVATE_VEHICLE", label: "Phương tiện tự túc" },
];

export const ESCORT_TITLE_OPTIONS: ReadonlyArray<{
  value: EscortTitle;
  label: string;
}> = [
  { value: "DOCTOR", label: "Bác sĩ" },
  { value: "ASSISTANT_DOCTOR", label: "Y sĩ" },
  { value: "NURSE", label: "Điều dưỡng" },
  { value: "MIDWIFE", label: "Hộ sinh" },
];

export const TRANSFER_VALIDITY_OPTIONS: ReadonlyArray<{
  value: TransferValidity;
  label: string;
}> = [
  { value: "TEN_WORKING_DAYS", label: "10 ngày làm việc" },
  { value: "ONE_YEAR", label: "1 năm" },
];

export const TRANSFER_STATUS_META: Readonly<
  Record<string, { label: string; badgeClass: string }>
> = {
  ISSUED: {
    label: "Chờ rời viện",
    badgeClass: "bg-warning-bg text-warning",
  },
  DEPARTED: {
    label: "Đã rời viện",
    badgeClass: "bg-normal-bg text-normal",
  },
  CANCELLED: {
    label: "Đã hủy",
    badgeClass: "bg-subsurface text-text-muted",
  },
};

export function getTransferReasonLabel(reason: string): string {
  return (
    TRANSFER_REASON_OPTIONS.find((item) => item.value === reason)?.label ??
    reason
  );
}

export function getTransportLabel(transport: string): string {
  return (
    TRANSPORT_OPTIONS.find((item) => item.value === transport)?.label ??
    transport
  );
}

export function getEscortTitleLabel(title: string): string {
  return (
    ESCORT_TITLE_OPTIONS.find((item) => item.value === title)?.label ?? title
  );
}

export function getTransferValidityLabel(validity: string): string {
  return (
    TRANSFER_VALIDITY_OPTIONS.find((item) => item.value === validity)?.label ??
    validity
  );
}

export function validateSignTransferRequest(
  payload: SignTransferRequest,
  hasInsurance: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!payload.destinationName.trim()) {
    errors.destinationName = "Vui lòng nhập cơ sở tiếp nhận.";
  }
  const condition = payload.conditionAtTransfer.trim();
  if (
    condition.length < TRANSFER_TEXT_MIN_LENGTH ||
    condition.length > TRANSFER_TEXT_MAX_LENGTH
  ) {
    errors.conditionAtTransfer = `Tình trạng lúc chuyển phải từ ${TRANSFER_TEXT_MIN_LENGTH} đến ${TRANSFER_TEXT_MAX_LENGTH} ký tự.`;
  }
  const plan = payload.treatmentPlan.trim();
  if (
    plan.length < TRANSFER_TEXT_MIN_LENGTH ||
    plan.length > TRANSFER_TEXT_MAX_LENGTH
  ) {
    errors.treatmentPlan = `Hướng điều trị phải từ ${TRANSFER_TEXT_MIN_LENGTH} đến ${TRANSFER_TEXT_MAX_LENGTH} ký tự.`;
  }
  if (!payload.explainedTo.trim()) {
    errors.explainedTo = "Vui lòng nhập tên người được giải thích.";
  }
  if (payload.reason === "BEYOND_CAPABILITY") {
    const opinion = payload.consultationOpinion?.trim() ?? "";
    if (
      opinion.length < TRANSFER_TEXT_MIN_LENGTH ||
      opinion.length > TRANSFER_TEXT_MAX_LENGTH
    ) {
      errors.consultationOpinion = `Ý kiến hội chẩn phải từ ${TRANSFER_TEXT_MIN_LENGTH} đến ${TRANSFER_TEXT_MAX_LENGTH} ký tự.`;
    }
  }
  if (payload.reason === "PATIENT_REQUEST") {
    if (!payload.requestedBy?.trim()) {
      errors.requestedBy = "Vui lòng nhập tên người yêu cầu chuyển viện.";
    }
    if (hasInsurance && !payload.insuranceNoticeConfirmed) {
      errors.insuranceNoticeConfirmed =
        "Phải xác nhận đã thông báo mức hưởng BHYT.";
    }
  }
  if (payload.urgency === "EMERGENCY") {
    const contactName = payload.destinationContact?.fullName.trim() ?? "";
    const contactPhone = payload.destinationContact?.phone.trim() ?? "";
    if (!contactName || !TRANSFER_PHONE_PATTERN.test(contactPhone)) {
      errors.destinationContact =
        "Chuyển viện cấp cứu cần họ tên và số điện thoại hợp lệ của người liên hệ nơi nhận.";
    }
    const escortName = payload.escort?.fullName.trim() ?? "";
    const escortQual = payload.escort?.qualification.trim() ?? "";
    if (!escortName || !escortQual || !payload.escort?.title) {
      errors.escort =
        "Chuyển viện cấp cứu bắt buộc có đầy đủ thông tin người hộ tống.";
    }
  }
  return errors;
}

export const transferService = {
  prepareDraft(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<TransferDraftResponse> {
    return httpClient.get<TransferDraftResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/transfers/draft`,
      { signal: options?.signal },
    );
  },

  listByEncounter(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<TransferSummaryResponse[]> {
    return httpClient.get<TransferSummaryResponse[]>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/transfers`,
      { signal: options?.signal },
    );
  },

  signTransfer(
    encounterId: string,
    payload: SignTransferRequest,
    idempotencyKey: string = createIdempotencyKey("trf"),
  ): Promise<TransferSummaryResponse> {
    return httpClient.post<TransferSummaryResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId.trim())}/transfers`,
      payload,
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
  },

  viewTransfer(
    transferId: string,
    options?: { signal?: AbortSignal },
  ): Promise<HospitalTransferResponse> {
    return httpClient.get<HospitalTransferResponse>(
      `${TRANSFERS_BASE}/${encodeURIComponent(transferId.trim())}`,
      { signal: options?.signal },
    );
  },

  cancelTransfer(
    transferId: string,
    payload: CancelTransferRequest,
  ): Promise<TransferSummaryResponse> {
    return httpClient.post<TransferSummaryResponse>(
      `${TRANSFERS_BASE}/${encodeURIComponent(transferId.trim())}/cancel`,
      { reason: payload.reason.trim() },
    );
  },

  confirmDeparture(
    transferId: string,
    payload: ConfirmDepartureRequest,
  ): Promise<TransferSummaryResponse> {
    return httpClient.post<TransferSummaryResponse>(
      `${TRANSFERS_BASE}/${encodeURIComponent(transferId.trim())}/departure`,
      payload,
    );
  },
};

export default transferService;
