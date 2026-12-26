import type { PaginationMeta } from "@/types/common";
import type { AttachmentDownloadResponse } from "@/types/paraclinical";
import type {
  AvatarUploadInitResponse,
  OwnUnmaskResponse,
  PatientEncounterDetailResponse,
  PatientEncounterSummaryResponse,
  PatientInpatientSummaryResponse,
  PatientMedicationResponse,
  PatientParaclinicalResultDetailResponse,
  PatientParaclinicalResultSummaryResponse,
  PatientProfileResponse,
  PiiAttribute,
  UpdateOwnProfileRequest,
} from "@/types/patient";
import { httpClient } from "./httpClient";
import { formatPatientGender } from "./patientIntakeService";

const PATIENT_PORTAL_BASE = "/v1/patient";

export const DEFAULT_PORTAL_PAGE_SIZE = 10;

export const PORTAL_UNMASK_ATTRIBUTES: readonly PiiAttribute[] = [
  "CITIZEN_ID",
  "PHONE_NUMBER",
  "EMERGENCY_CONTACT_PHONE",
] as const;

export interface PortalPageQuery {
  page?: number;
  size?: number;
  signal?: AbortSignal;
}

export interface PortalPageResult<T> {
  items: T[];
  meta: PaginationMeta;
}

const ALLERGY_SEVERITY_META: Readonly<
  Record<string, { label: string; className: string }>
> = {
  ANAPHYLAXIS: {
    label: "Sốc phản vệ",
    className: "border-critical/25 bg-critical-bg text-critical",
  },
  SEVERE: {
    label: "Nặng",
    className: "border-critical/20 bg-critical-bg text-critical",
  },
  MODERATE: {
    label: "Trung bình",
    className: "border-warning/25 bg-warning-bg text-warning",
  },
  MILD: {
    label: "Nhẹ",
    className: "border-info/20 bg-info-bg text-info",
  },
};

const SERVICE_TYPE_LABELS: Readonly<Record<string, string>> = {
  LABORATORY: "Xét nghiệm",
  IMAGING: "Chẩn đoán hình ảnh",
};

const STATUS_LABELS: Readonly<Record<string, string>> = {
  COMPLETED: "Đã hoàn tất",
  AUTO_LOCKED: "Kết thúc do quá 24 giờ",
  DISCHARGED: "Đã xuất viện",
  ACTIVE: "Đang sử dụng",
};

function buildDefaultMeta(
  count: number,
  page = 0,
  size = DEFAULT_PORTAL_PAGE_SIZE,
): PaginationMeta {
  return {
    page,
    size,
    totalElements: count,
    totalPages: count > 0 ? 1 : 0,
    hasNext: false,
    hasPrevious: page > 0,
  };
}

function normalizePagedResult<T>(
  data: T[] | undefined,
  pagination: PaginationMeta | null | undefined,
  page = 0,
  size = DEFAULT_PORTAL_PAGE_SIZE,
): PortalPageResult<T> {
  const items = Array.isArray(data) ? data : [];
  return {
    items,
    meta: pagination ?? buildDefaultMeta(items.length, page, size),
  };
}

function buildPortalPageOptions(query: PortalPageQuery = {}) {
  const page = Math.max(0, query.page ?? 0);
  const size = Math.max(1, query.size ?? DEFAULT_PORTAL_PAGE_SIZE);
  return {
    page,
    size,
    requestOptions: {
      query: { page, size },
      signal: query.signal,
    },
  };
}

/**
 * Format ISO date (`YYYY-MM-DD`) into `DD/MM/YYYY` without timezone drift.
 * Full ISO timestamps fall through to Asia/Ho_Chi_Minh date formatting.
 */
export function formatPortalDate(value?: string | null): string {
  if (!value) return "—";
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

/**
 * Format ISO datetime into `DD/MM/YYYY HH:mm` (Vietnam hospital timezone).
 */
export function formatPortalDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return formatPortalDate(value);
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

export function formatPortalFileSize(bytes?: number | null): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function getAllergySeverityMeta(severity?: string | null): {
  label: string;
  className: string;
} {
  if (!severity) {
    return {
      label: "Chưa rõ",
      className: "border-border-subtle bg-subsurface text-text-secondary",
    };
  }
  return (
    ALLERGY_SEVERITY_META[severity.toUpperCase()] ?? {
      label: severity,
      className: "border-border-subtle bg-subsurface text-text-secondary",
    }
  );
}

export function formatParaclinicalServiceType(serviceType?: string | null): string {
  if (!serviceType) return "Cận lâm sàng";
  return SERVICE_TYPE_LABELS[serviceType.toUpperCase()] ?? serviceType;
}

export function formatPortalStatus(status?: string | null): string {
  if (!status) return "—";
  return STATUS_LABELS[status.toUpperCase()] ?? status;
}

export function formatPortalGender(gender?: string | null): string {
  return formatPatientGender(gender);
}

/**
 * Check whether an attachment download URL uses safe HTTP/HTTPS protocol.
 */
export function isSafePortalDownloadUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getUnmaskableProfileAttributes(
  profile: PatientProfileResponse | null | undefined,
): PiiAttribute[] {
  if (!profile) return [];
  const attributes: PiiAttribute[] = [];
  if (profile.citizenIdMasked) attributes.push("CITIZEN_ID");
  if (profile.phoneNumberMasked) attributes.push("PHONE_NUMBER");
  if (profile.emergencyContact?.phoneMasked) {
    attributes.push("EMERGENCY_CONTACT_PHONE");
  }
  return attributes;
}

export interface PortalTabSlice<T> {
  items: T[];
  meta: PaginationMeta | null;
  page: number;
  loading: boolean;
  error: string;
  loaded: boolean;
  nonce: number;
}

export function createInitialPortalTabSlice<T>(): PortalTabSlice<T> {
  return {
    items: [],
    meta: null,
    page: 0,
    loading: false,
    error: "",
    loaded: false,
    nonce: 0,
  };
}

export function applyPortalTabPageChange<T>(
  prev: PortalTabSlice<T>,
  nextPage: number,
): PortalTabSlice<T> {
  return {
    ...prev,
    page: Math.max(0, nextPage),
    loading: true,
    error: "",
    nonce: prev.nonce + 1,
  };
}

export function applyPortalTabRefresh<T>(
  prev: PortalTabSlice<T>,
): PortalTabSlice<T> {
  return {
    ...prev,
    loading: true,
    error: "",
    nonce: prev.nonce + 1,
  };
}

export function applyPortalTabFetchSuccess<T>(
  prev: PortalTabSlice<T>,
  result: PortalPageResult<T>,
): PortalTabSlice<T> {
  return {
    ...prev,
    items: result.items,
    meta: result.meta,
    loading: false,
    error: "",
    loaded: true,
  };
}

export function applyPortalTabFetchError<T>(
  prev: PortalTabSlice<T>,
  message: string,
): PortalTabSlice<T> {
  return {
    ...prev,
    loading: false,
    loaded: true,
    error: message,
  };
}

export const patientPortalService = {
  getProfile(options?: { signal?: AbortSignal }): Promise<PatientProfileResponse> {
    return httpClient.get<PatientProfileResponse>(
      `${PATIENT_PORTAL_BASE}/profile`,
      { signal: options?.signal },
    );
  },

  unmaskOwnPii(
    attributes: readonly PiiAttribute[],
    options?: { signal?: AbortSignal },
  ): Promise<OwnUnmaskResponse> {
    const unique = Array.from(new Set(attributes)).slice(0, 3);
    return httpClient.post<OwnUnmaskResponse>(
      `${PATIENT_PORTAL_BASE}/profile/unmask`,
      { attributes: unique },
      { signal: options?.signal },
    );
  },

  async listEncounters(
    query: PortalPageQuery = {},
  ): Promise<PortalPageResult<PatientEncounterSummaryResponse>> {
    const { page, size, requestOptions } = buildPortalPageOptions(query);
    const envelope = await httpClient.requestEnvelope<
      PatientEncounterSummaryResponse[]
    >(`${PATIENT_PORTAL_BASE}/encounters`, requestOptions);
    return normalizePagedResult(envelope.data, envelope.pagination, page, size);
  },

  getEncounterDetail(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<PatientEncounterDetailResponse> {
    return httpClient.get<PatientEncounterDetailResponse>(
      `${PATIENT_PORTAL_BASE}/encounters/${encodeURIComponent(encounterId)}`,
      { signal: options?.signal },
    );
  },

  async listInpatientRecords(
    query: PortalPageQuery = {},
  ): Promise<PortalPageResult<PatientInpatientSummaryResponse>> {
    const { page, size, requestOptions } = buildPortalPageOptions(query);
    const envelope = await httpClient.requestEnvelope<
      PatientInpatientSummaryResponse[]
    >(`${PATIENT_PORTAL_BASE}/inpatient-records`, requestOptions);
    return normalizePagedResult(envelope.data, envelope.pagination, page, size);
  },

  async listCurrentMedications(
    query: PortalPageQuery = {},
  ): Promise<PortalPageResult<PatientMedicationResponse>> {
    const { page, size, requestOptions } = buildPortalPageOptions(query);
    const envelope = await httpClient.requestEnvelope<
      PatientMedicationResponse[]
    >(`${PATIENT_PORTAL_BASE}/medications/current`, requestOptions);
    return normalizePagedResult(envelope.data, envelope.pagination, page, size);
  },

  async listParaclinicalResults(
    query: PortalPageQuery = {},
  ): Promise<PortalPageResult<PatientParaclinicalResultSummaryResponse>> {
    const { page, size, requestOptions } = buildPortalPageOptions(query);
    const envelope = await httpClient.requestEnvelope<
      PatientParaclinicalResultSummaryResponse[]
    >(`${PATIENT_PORTAL_BASE}/paraclinical-results`, requestOptions);
    return normalizePagedResult(envelope.data, envelope.pagination, page, size);
  },

  getParaclinicalResultDetail(
    detailId: string,
    options?: { signal?: AbortSignal },
  ): Promise<PatientParaclinicalResultDetailResponse> {
    return httpClient.get<PatientParaclinicalResultDetailResponse>(
      `${PATIENT_PORTAL_BASE}/paraclinical-results/${encodeURIComponent(detailId)}`,
      { signal: options?.signal },
    );
  },

  getAttachmentDownloadUrl(
    detailId: string,
    attachmentId: string,
    options?: { signal?: AbortSignal },
  ): Promise<AttachmentDownloadResponse> {
    return httpClient.get<AttachmentDownloadResponse>(
      `${PATIENT_PORTAL_BASE}/paraclinical-results/${encodeURIComponent(detailId)}/attachments/${encodeURIComponent(attachmentId)}/download-url`,
      { signal: options?.signal },
    );
  },

  updateProfile(
    payload: UpdateOwnProfileRequest,
  ): Promise<PatientProfileResponse> {
    const body: UpdateOwnProfileRequest = {};
    if (payload.phoneNumber !== undefined) {
      const cleaned = payload.phoneNumber.replace(/\s+/g, "");
      if (cleaned) body.phoneNumber = cleaned;
    }
    if (payload.address !== undefined) {
      body.address = payload.address.trim();
    }
    if (payload.emergencyContactName !== undefined) {
      const cleaned = payload.emergencyContactName.trim();
      if (cleaned) body.emergencyContactName = cleaned;
    }
    if (payload.emergencyContactPhone !== undefined) {
      const cleaned = payload.emergencyContactPhone.replace(/\s+/g, "");
      if (cleaned) body.emergencyContactPhone = cleaned;
    }
    return httpClient.patch<PatientProfileResponse>(
      `${PATIENT_PORTAL_BASE}/profile`,
      body,
    );
  },

  initAvatarUpload(
    contentType: string,
    sizeBytes: number,
  ): Promise<AvatarUploadInitResponse> {
    return httpClient.post<AvatarUploadInitResponse>(
      `${PATIENT_PORTAL_BASE}/profile/avatar/upload-url`,
      { contentType, sizeBytes },
    );
  },

  confirmAvatarUpload(objectKey: string): Promise<PatientProfileResponse> {
    return httpClient.post<PatientProfileResponse>(
      `${PATIENT_PORTAL_BASE}/profile/avatar/confirm`,
      { objectKey },
    );
  },

  async uploadAvatar(file: File): Promise<PatientProfileResponse> {
    const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowed.has(file.type)) {
      throw new Error("Ảnh đại diện chỉ hỗ trợ định dạng JPEG, PNG hoặc WebP.");
    }
    if (file.size < 1 || file.size > 5 * 1024 * 1024) {
      throw new Error("Kích thước ảnh đại diện tối đa 5 MB.");
    }
    const init = await this.initAvatarUpload(file.type, file.size);
    const putResponse = await fetch(init.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": init.contentType },
      body: file,
    });
    if (!putResponse.ok) {
      throw new Error("Không thể tải ảnh đại diện lên kho lưu trữ. Vui lòng thử lại.");
    }
    return this.confirmAvatarUpload(init.objectKey);
  },
};

export default patientPortalService;
