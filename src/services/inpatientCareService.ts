import type { PaginationMeta } from "@/types/common";
import type {
  AdmissionResponse,
  AdmitPatientRequest,
  BedCardResponse,
  BedDetailResponse,
  BedFilterDepartmentResponse,
  BedFilterResponse,
  BedFilterStatus,
  BedStatus,
  DischargeRequest,
  DischargeResponse,
  DoctorSummaryDto,
  InpatientDepartmentResponse,
  InpatientQueueItemResponse,
  ProgressNoteResponse,
  RecordProgressNoteRequest,
  TransferBedRequest,
} from "@/types/inpatient";
import type { BedUpdatedEvent } from "@/types/monitoring";
import { httpClient } from "./httpClient";

const BEDS_BASE = "/v1/beds";
const INPATIENT_RECORDS_BASE = "/v1/inpatient-records";
const INPATIENT_DEPARTMENTS_BASE = "/v1/inpatient-departments";
const ENCOUNTERS_BASE = "/v1/encounters";

export const INPATIENT_QUEUE_DEFAULT_PAGE_SIZE = 20;
export const INPATIENT_NOTES_DEFAULT_PAGE_SIZE = 20;
export const TRANSFER_REASON_MIN_LENGTH = 5;
export const TRANSFER_REASON_MAX_LENGTH = 255;
export const NOTE_NARRATIVE_MIN_LENGTH = 10;
export const NOTE_TEXT_MAX_LENGTH = 2000;
export const DISCHARGE_TEXT_MIN_LENGTH = 10;
export const DISCHARGE_TEXT_MAX_LENGTH = 2000;
export const ADMISSION_DIAGNOSIS_MIN_LENGTH = 5;
export const ADMISSION_DIAGNOSIS_MAX_LENGTH = 500;

export interface BedBoardQuery {
  department?: string;
  room?: string;
  status?: BedFilterStatus | "";
  signal?: AbortSignal;
}

export interface WaitingQueueQuery {
  department?: string;
  page?: number;
  size?: number;
  signal?: AbortSignal;
}

export interface ProgressNotesQuery {
  page?: number;
  size?: number;
  signal?: AbortSignal;
}

export interface PagedInpatientResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface ActiveBedBoardFilter {
  department?: string;
  room?: string;
  status?: BedFilterStatus | "";
}

export const BED_STATUS_META: Readonly<
  Record<
    BedStatus | string,
    { label: string; badgeClass: string; dotClass: string; tooltip: string }
  >
> = {
  AVAILABLE: {
    label: "Trống",
    badgeClass:
      "border-bed-available-border/40 bg-bed-available-bg text-bed-available",
    dotClass: "bg-bed-available-border",
    tooltip: "Giường trống sẵn sàng tiếp nhận bệnh nhân nội trú mới",
  },
  OCCUPIED: {
    label: "Đang sử dụng",
    badgeClass:
      "border-bed-occupied-border/40 bg-bed-occupied-bg text-bed-occupied",
    dotClass: "bg-bed-occupied-border",
    tooltip: "Giường đang điều trị · Bệnh án nội trú liên kết hợp lệ",
  },
  PENDING_DISINFECTION: {
    label: "Chờ khử khuẩn",
    badgeClass: "border-bed-maintenance-border bg-surface text-bed-maintenance",
    dotClass: "bg-bed-maintenance-border",
    tooltip: "Giường vừa trả · Chờ điều dưỡng khử khuẩn và xác nhận sẵn sàng",
  },
  MAINTENANCE: {
    label: "Bảo trì",
    badgeClass: "border-bed-maintenance-border bg-surface text-bed-maintenance",
    dotClass: "bg-bed-maintenance-border",
    tooltip: "Đang khử khuẩn / bảo trì buồng bệnh · Cần điều dưỡng xác nhận sẵn sàng",
  },
};

export const CARD_STATUS_META: Readonly<
  Record<string, { label: string; pillClass: string }>
> = {
  RED: {
    label: "Cảnh báo đỏ",
    pillClass: "border-sptt-red-border bg-sptt-red-bg text-sptt-red",
  },
  YELLOW: {
    label: "Cảnh báo vàng",
    pillClass: "border-sptt-yellow-border bg-sptt-yellow-bg text-sptt-yellow",
  },
  NORMAL: {
    label: "Ổn định",
    pillClass: "border-sptt-stable-border bg-sptt-stable-bg text-sptt-stable",
  },
  INCOMPLETE: {
    label: "Thiếu sinh hiệu",
    pillClass:
      "border-dashed border-sptt-incomplete-border bg-sptt-incomplete-bg text-sptt-incomplete",
  },
};

export function isMaintenanceBedStatus(status?: BedStatus | string | null): boolean {
  return status === "MAINTENANCE" || status === "PENDING_DISINFECTION";
}

export function createIdempotencyKey(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `idemp-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function normalizePagedResult<T>(
  data: T[] | undefined,
  pagination: PaginationMeta | null | undefined,
  page: number,
  size: number,
): PagedInpatientResult<T> {
  const items = Array.isArray(data) ? data : [];
  return {
    items,
    meta: pagination ?? {
      page,
      size,
      totalElements: items.length,
      totalPages: items.length > 0 ? 1 : 0,
      hasNext: false,
      hasPrevious: page > 0,
    },
  };
}

export function formatWaitingDuration(waitingMinutes: number): string {
  if (!Number.isFinite(waitingMinutes) || waitingMinutes <= 0) {
    return "Vừa chỉ định";
  }
  if (waitingMinutes < 60) {
    return `${waitingMinutes} phút`;
  }
  const hours = Math.floor(waitingMinutes / 60);
  const mins = waitingMinutes % 60;
  return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
}

export function formatInpatientDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const datePart = parsed.toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const timePart = parsed.toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${datePart} ${timePart}`;
}

export function validateTransferReason(reason: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = reason.trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: "Phải nhập lý do chuyển giường." };
  }
  if (trimmed.length < TRANSFER_REASON_MIN_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Lý do chuyển giường tối thiểu ${TRANSFER_REASON_MIN_LENGTH} ký tự.`,
    };
  }
  if (trimmed.length > TRANSFER_REASON_MAX_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Lý do chuyển giường tối đa ${TRANSFER_REASON_MAX_LENGTH} ký tự.`,
    };
  }
  return { valid: true, trimmed };
}

export function validateProgressNoteForm(input: {
  clinicalNarrative: string;
  assessment?: string;
  examinationFindings?: string;
  treatmentAdjustments?: string;
}): {
  payload?: RecordProgressNoteRequest;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const clinicalNarrative = input.clinicalNarrative.trim();
  const assessment = input.assessment?.trim() || null;
  const examinationFindings = input.examinationFindings?.trim() || null;
  const treatmentAdjustments = input.treatmentAdjustments?.trim() || null;

  if (clinicalNarrative.length < NOTE_NARRATIVE_MIN_LENGTH) {
    errors.clinicalNarrative = `Diễn biến bệnh phải từ ${NOTE_NARRATIVE_MIN_LENGTH} đến ${NOTE_TEXT_MAX_LENGTH} ký tự.`;
  } else if (clinicalNarrative.length > NOTE_TEXT_MAX_LENGTH) {
    errors.clinicalNarrative = `Diễn biến bệnh tối đa ${NOTE_TEXT_MAX_LENGTH} ký tự.`;
  }

  if (assessment && assessment.length > NOTE_TEXT_MAX_LENGTH) {
    errors.assessment = `Nhận định lâm sàng tối đa ${NOTE_TEXT_MAX_LENGTH} ký tự.`;
  }
  if (examinationFindings && examinationFindings.length > NOTE_TEXT_MAX_LENGTH) {
    errors.examinationFindings = `Kết quả thăm khám tối đa ${NOTE_TEXT_MAX_LENGTH} ký tự.`;
  }
  if (
    treatmentAdjustments &&
    treatmentAdjustments.length > NOTE_TEXT_MAX_LENGTH
  ) {
    errors.treatmentAdjustments = `Điều chỉnh điều trị tối đa ${NOTE_TEXT_MAX_LENGTH} ký tự.`;
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    errors,
    payload: {
      clinicalNarrative,
      assessment,
      examinationFindings,
      treatmentAdjustments,
    },
  };
}

export function validateDischargeForm(input: {
  conclusion: string;
  dischargeCondition: string;
  followUpInstructions: string;
}): {
  payload?: DischargeRequest;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const conclusion = input.conclusion.trim();
  const dischargeCondition = input.dischargeCondition.trim();
  const followUpInstructions = input.followUpInstructions.trim();

  if (
    conclusion.length < DISCHARGE_TEXT_MIN_LENGTH ||
    conclusion.length > DISCHARGE_TEXT_MAX_LENGTH
  ) {
    errors.conclusion = `Kết luận điều trị phải từ ${DISCHARGE_TEXT_MIN_LENGTH} đến ${DISCHARGE_TEXT_MAX_LENGTH} ký tự.`;
  }
  if (
    dischargeCondition.length < DISCHARGE_TEXT_MIN_LENGTH ||
    dischargeCondition.length > DISCHARGE_TEXT_MAX_LENGTH
  ) {
    errors.dischargeCondition = `Tình trạng khi xuất viện phải từ ${DISCHARGE_TEXT_MIN_LENGTH} đến ${DISCHARGE_TEXT_MAX_LENGTH} ký tự.`;
  }
  if (
    followUpInstructions.length < DISCHARGE_TEXT_MIN_LENGTH ||
    followUpInstructions.length > DISCHARGE_TEXT_MAX_LENGTH
  ) {
    errors.followUpInstructions = `Hướng dẫn sau xuất viện phải từ ${DISCHARGE_TEXT_MIN_LENGTH} đến ${DISCHARGE_TEXT_MAX_LENGTH} ký tự.`;
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    errors,
    payload: { conclusion, dischargeCondition, followUpInstructions },
  };
}

export function validateAdmissionForm(input: {
  treatmentDepartmentCode: string;
  attendingDoctorId: string;
  admissionDiagnosis: string;
  icd10Code: string;
}): {
  payload?: AdmitPatientRequest;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const treatmentDepartmentCode = input.treatmentDepartmentCode.trim();
  const attendingDoctorId = input.attendingDoctorId.trim();
  const admissionDiagnosis = input.admissionDiagnosis.trim();
  const icd10Code = input.icd10Code.trim();

  if (!treatmentDepartmentCode) {
    errors.treatmentDepartmentCode = "Vui lòng chọn khoa điều trị.";
  }
  if (!attendingDoctorId) {
    errors.attendingDoctorId = "Vui lòng chọn bác sĩ phụ trách.";
  }
  if (!icd10Code) {
    errors.icd10Code = "Vui lòng chọn mã chẩn đoán ICD-10.";
  } else if (icd10Code.length > 20) {
    errors.icd10Code = "Mã ICD-10 tối đa 20 ký tự.";
  }
  if (
    admissionDiagnosis.length < ADMISSION_DIAGNOSIS_MIN_LENGTH ||
    admissionDiagnosis.length > ADMISSION_DIAGNOSIS_MAX_LENGTH
  ) {
    errors.admissionDiagnosis = `Chẩn đoán nhập viện phải từ ${ADMISSION_DIAGNOSIS_MIN_LENGTH} đến ${ADMISSION_DIAGNOSIS_MAX_LENGTH} ký tự.`;
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    errors,
    payload: {
      treatmentDepartmentCode,
      attendingDoctorId,
      admissionDiagnosis,
      icd10Code,
    },
  };
}

function matchesStatusFilter(
  bedStatus: BedStatus | string,
  filterStatus?: BedFilterStatus | "",
): boolean {
  if (!filterStatus) return true;
  if (filterStatus === "MAINTENANCE") {
    return isMaintenanceBedStatus(bedStatus);
  }
  return bedStatus === filterStatus;
}

/**
 * Reconcile a `BED_UPDATED` SSE payload against the visible bed cards array without mutation.
 */
export function applyBedUpdatedEvent(
  currentBeds: readonly BedCardResponse[],
  event: BedUpdatedEvent,
  activeFilter: ActiveBedBoardFilter = {},
): BedCardResponse[] {
  const updated = event.card;
  if (!updated || !updated.bedId) {
    return [...currentBeds];
  }

  if (activeFilter.department && activeFilter.department !== event.department) {
    return [...currentBeds];
  }

  const existingIndex = currentBeds.findIndex(
    (item) => item.bedId === updated.bedId,
  );
  const matchesStatus = matchesStatusFilter(updated.bedStatus, activeFilter.status);

  if (existingIndex >= 0) {
    if (!matchesStatus) {
      return currentBeds.filter((item) => item.bedId !== updated.bedId);
    }
    return currentBeds.map((item, idx) =>
      idx === existingIndex ? updated : item,
    );
  }

  // Only insert unknown cards when room filter isn't active (BedCardResponse does not carry roomNumber).
  if (!activeFilter.room && matchesStatus) {
    return [...currentBeds, updated];
  }

  return [...currentBeds];
}

export const inpatientCareService = {
  async getBedFilters(options?: {
    signal?: AbortSignal;
  }): Promise<BedFilterDepartmentResponse[]> {
    const response = await httpClient.get<BedFilterResponse>(
      `${BEDS_BASE}/filters`,
      { signal: options?.signal },
    );
    return Array.isArray(response?.departments) ? response.departments : [];
  },

  async listBeds(query: BedBoardQuery = {}): Promise<BedCardResponse[]> {
    const list = await httpClient.get<BedCardResponse[]>(BEDS_BASE, {
      query: {
        department: query.department?.trim() || undefined,
        room: query.room?.trim() || undefined,
        status: query.status || undefined,
      },
      signal: query.signal,
    });
    return Array.isArray(list) ? list : [];
  },

  getBedDetail(
    bedId: string,
    options?: { signal?: AbortSignal },
  ): Promise<BedDetailResponse> {
    return httpClient.get<BedDetailResponse>(
      `${BEDS_BASE}/${encodeURIComponent(bedId)}`,
      { signal: options?.signal },
    );
  },

  async listAvailableBeds(
    inpatientId: string,
    options?: { signal?: AbortSignal },
  ): Promise<BedCardResponse[]> {
    const list = await httpClient.get<BedCardResponse[]>(
      `${BEDS_BASE}/available`,
      {
        query: { inpatientId: inpatientId.trim() },
        signal: options?.signal,
      },
    );
    return Array.isArray(list) ? list : [];
  },

  markBedReady(bedId: string): Promise<BedDetailResponse> {
    return httpClient.post<BedDetailResponse>(
      `${BEDS_BASE}/${encodeURIComponent(bedId)}/ready`,
    );
  },

  async listWaitingQueue(
    query: WaitingQueueQuery = {},
  ): Promise<PagedInpatientResult<InpatientQueueItemResponse>> {
    const page = Math.max(0, query.page ?? 0);
    const size = Math.min(
      100,
      Math.max(1, query.size ?? INPATIENT_QUEUE_DEFAULT_PAGE_SIZE),
    );
    const envelope = await httpClient.requestEnvelope<
      InpatientQueueItemResponse[]
    >(`${INPATIENT_RECORDS_BASE}/queue`, {
      query: {
        department: query.department?.trim() || undefined,
        page,
        size,
      },
      signal: query.signal,
    });
    return normalizePagedResult(envelope.data, envelope.pagination, page, size);
  },

  allocateBed(inpatientId: string, bedId: string): Promise<BedDetailResponse> {
    return httpClient.post<BedDetailResponse>(
      `${INPATIENT_RECORDS_BASE}/${encodeURIComponent(inpatientId)}/bed-allocation`,
      { bedId: bedId.trim() },
    );
  },

  transferBed(
    inpatientId: string,
    payload: TransferBedRequest,
  ): Promise<BedDetailResponse> {
    return httpClient.post<BedDetailResponse>(
      `${INPATIENT_RECORDS_BASE}/${encodeURIComponent(inpatientId)}/bed-transfer`,
      {
        targetBedId: payload.targetBedId.trim(),
        reason: payload.reason.trim(),
      },
    );
  },

  async listProgressNotes(
    inpatientId: string,
    query: ProgressNotesQuery = {},
  ): Promise<PagedInpatientResult<ProgressNoteResponse>> {
    const page = Math.max(0, query.page ?? 0);
    const size = Math.min(
      100,
      Math.max(1, query.size ?? INPATIENT_NOTES_DEFAULT_PAGE_SIZE),
    );
    const envelope = await httpClient.requestEnvelope<ProgressNoteResponse[]>(
      `${INPATIENT_RECORDS_BASE}/${encodeURIComponent(inpatientId)}/progress-notes`,
      {
        query: { page, size },
        signal: query.signal,
      },
    );
    return normalizePagedResult(envelope.data, envelope.pagination, page, size);
  },

  recordProgressNote(
    inpatientId: string,
    payload: RecordProgressNoteRequest,
    idempotencyKey?: string,
  ): Promise<ProgressNoteResponse> {
    const key = idempotencyKey?.trim() || createIdempotencyKey();
    return httpClient.post<ProgressNoteResponse>(
      `${INPATIENT_RECORDS_BASE}/${encodeURIComponent(inpatientId)}/progress-notes`,
      payload,
      {
        headers: { "Idempotency-Key": key },
      },
    );
  },

  dischargeInpatient(
    inpatientId: string,
    payload: DischargeRequest,
  ): Promise<DischargeResponse> {
    return httpClient.post<DischargeResponse>(
      `${INPATIENT_RECORDS_BASE}/${encodeURIComponent(inpatientId)}/discharge`,
      payload,
    );
  },

  async listInpatientDepartments(options?: {
    signal?: AbortSignal;
  }): Promise<InpatientDepartmentResponse[]> {
    const list = await httpClient.get<InpatientDepartmentResponse[]>(
      INPATIENT_DEPARTMENTS_BASE,
      { signal: options?.signal },
    );
    return Array.isArray(list) ? list : [];
  },

  async listDepartmentDoctors(
    departmentCode: string,
    options?: { signal?: AbortSignal },
  ): Promise<DoctorSummaryDto[]> {
    const list = await httpClient.get<DoctorSummaryDto[]>(
      `${INPATIENT_DEPARTMENTS_BASE}/${encodeURIComponent(departmentCode)}/doctors`,
      { signal: options?.signal },
    );
    return Array.isArray(list) ? list : [];
  },

  admitPatient(
    encounterId: string,
    payload: AdmitPatientRequest,
    idempotencyKey?: string,
  ): Promise<AdmissionResponse> {
    const key = idempotencyKey?.trim() || createIdempotencyKey();
    return httpClient.post<AdmissionResponse>(
      `${ENCOUNTERS_BASE}/${encodeURIComponent(encounterId)}/admission`,
      payload,
      {
        headers: { "Idempotency-Key": key },
      },
    );
  },
};

export default inpatientCareService;
