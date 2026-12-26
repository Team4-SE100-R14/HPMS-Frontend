import type {
  BedCapacityReportResponse,
  BedUsageHistoryQuery,
  BedUsageHistoryResult,
  BedUsageItem,
  ExportedReportFile,
  ExportReportRequest,
  IcdFrequencyQuery,
  IcdFrequencyReportResponse,
  MedicationSafetyQuery,
  MedicationSafetyReportResponse,
  OperationalReportCode,
  PatientVolumeQuery,
  PatientVolumeReportResponse,
  VitalTrendQuery,
  VitalTrendReportResponse,
} from "@/types/analytics";
import type { PaginationMeta } from "@/types/common";
import { parseContentDispositionFileName } from "@/utils/reports";
import { httpClient } from "./httpClient";

const REPORTS_BASE = "/v1/reports";

export const ALL_DEPARTMENTS_SCOPE = "ALL";
export const BED_HISTORY_DEFAULT_PAGE_SIZE = 20;
export const BED_HISTORY_MAX_PAGE_SIZE = 200;
export const ICD_TOP_OPTIONS = [10, 50] as const;
export const MEDICATION_SAFETY_MAX_CASE_LIST = 200;

function trimToUndefined(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizePagination(
  meta: PaginationMeta | null | undefined,
  page: number,
  size: number,
  itemCount: number,
): PaginationMeta {
  if (meta) {
    return meta;
  }
  const safeSize = Math.max(1, size);
  const totalElements = itemCount;
  const totalPages = Math.max(1, Math.ceil(totalElements / safeSize));
  return {
    page,
    size: safeSize,
    totalElements,
    totalPages,
    hasNext: page + 1 < totalPages,
    hasPrevious: page > 0,
  };
}

function buildFallbackExportFileName(
  code: OperationalReportCode,
  format: ExportReportRequest["format"],
): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .slice(0, 15);
  return `${code}_${stamp}.${format.toLowerCase()}`;
}

function sanitizeExportPayload(request: ExportReportRequest): ExportReportRequest {
  const payload: ExportReportRequest = { format: request.format };
  if (request.from) payload.from = request.from.trim();
  if (request.to) payload.to = request.to.trim();
  if (request.mode) payload.mode = request.mode;
  const department = trimToUndefined(request.department);
  if (department) payload.department = department;
  if (request.gender) payload.gender = request.gender;
  if (request.ageGroup) payload.ageGroup = request.ageGroup;
  if (request.top !== undefined) payload.top = request.top;
  if (request.severity && request.severity.length > 0) {
    payload.severity = [...request.severity];
  }
  const doctorId = trimToUndefined(request.doctorId);
  if (doctorId) payload.doctorId = doctorId;
  const medication = trimToUndefined(request.medication);
  if (medication) payload.medication = medication;
  const patientId = trimToUndefined(request.patientId);
  if (patientId) payload.patientId = patientId;
  if (request.parameters && request.parameters.length > 0) {
    payload.parameters = [...request.parameters];
  }
  if (request.resolution) payload.resolution = request.resolution;
  return payload;
}

export function downloadExportedReport(file: ExportedReportFile): void {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const reportService = {
  getPatientVolume(
    params: PatientVolumeQuery,
    options?: { signal?: AbortSignal },
  ): Promise<PatientVolumeReportResponse> {
    return httpClient.get<PatientVolumeReportResponse>(
      `${REPORTS_BASE}/patient-volume`,
      {
        query: {
          from: params.from.trim(),
          to: params.to.trim(),
          mode: params.mode,
        },
        signal: options?.signal,
      },
    );
  },

  getBedCapacity(
    department = ALL_DEPARTMENTS_SCOPE,
    options?: { signal?: AbortSignal },
  ): Promise<BedCapacityReportResponse> {
    return httpClient.get<BedCapacityReportResponse>(
      `${REPORTS_BASE}/bed-capacity`,
      {
        query: {
          department: trimToUndefined(department) ?? ALL_DEPARTMENTS_SCOPE,
        },
        signal: options?.signal,
      },
    );
  },

  async getBedUsageHistory(
    params: BedUsageHistoryQuery = {},
    options?: { signal?: AbortSignal },
  ): Promise<BedUsageHistoryResult> {
    const rawPage = params.page ?? 0;
    const rawSize = params.size ?? BED_HISTORY_DEFAULT_PAGE_SIZE;
    const page = Number.isFinite(rawPage) ? Math.max(0, Math.floor(rawPage)) : 0;
    const size = Number.isFinite(rawSize)
      ? Math.min(BED_HISTORY_MAX_PAGE_SIZE, Math.max(1, Math.floor(rawSize)))
      : BED_HISTORY_DEFAULT_PAGE_SIZE;

    const envelope = await httpClient.requestEnvelope<BedUsageItem[]>(
      `${REPORTS_BASE}/bed-capacity/history`,
      {
        method: "GET",
        query: {
          department: trimToUndefined(params.department) ?? ALL_DEPARTMENTS_SCOPE,
          page,
          size,
        },
        signal: options?.signal,
      },
    );

    const items = Array.isArray(envelope.data) ? envelope.data : [];
    return {
      items,
      pagination: normalizePagination(
        envelope.pagination,
        page,
        size,
        items.length,
      ),
    };
  },

  getIcdFrequency(
    params: IcdFrequencyQuery,
    options?: { signal?: AbortSignal },
  ): Promise<IcdFrequencyReportResponse> {
    return httpClient.get<IcdFrequencyReportResponse>(
      `${REPORTS_BASE}/icd-frequency`,
      {
        query: {
          from: params.from.trim(),
          to: params.to.trim(),
          gender: params.gender ? params.gender : undefined,
          ageGroup: params.ageGroup ? params.ageGroup : undefined,
          top: params.top ?? 10,
        },
        signal: options?.signal,
      },
    );
  },

  getMedicationSafety(
    params: MedicationSafetyQuery,
    options?: { signal?: AbortSignal },
  ): Promise<MedicationSafetyReportResponse> {
    return httpClient.get<MedicationSafetyReportResponse>(
      `${REPORTS_BASE}/medication-safety`,
      {
        query: {
          from: params.from.trim(),
          to: params.to.trim(),
          severity:
            params.severity && params.severity.length > 0
              ? params.severity
              : undefined,
          doctorId: trimToUndefined(params.doctorId),
          medication: trimToUndefined(params.medication),
        },
        signal: options?.signal,
      },
    );
  },

  getVitalTrends(
    params: VitalTrendQuery,
    options?: { signal?: AbortSignal },
  ): Promise<VitalTrendReportResponse> {
    return httpClient.get<VitalTrendReportResponse>(
      `${REPORTS_BASE}/vital-trends`,
      {
        query: {
          patientId: params.patientId.trim(),
          resolution: params.resolution,
          parameters:
            params.parameters && params.parameters.length > 0
              ? params.parameters
              : undefined,
        },
        signal: options?.signal,
      },
    );
  },

  async exportReport(
    code: OperationalReportCode,
    request: ExportReportRequest,
    options?: { signal?: AbortSignal },
  ): Promise<ExportedReportFile> {
    const payload = sanitizeExportPayload(request);
    const { blob, headers } = await httpClient.requestBlob(
      `${REPORTS_BASE}/${encodeURIComponent(code)}/export`,
      {
        method: "POST",
        body: payload,
        signal: options?.signal,
      },
    );
    const fallbackName = buildFallbackExportFileName(code, payload.format);
    const fileName = parseContentDispositionFileName(
      headers.get("content-disposition"),
      fallbackName,
    );
    const sha256 = trimToUndefined(headers.get("x-report-sha256") ?? undefined) ?? null;
    const contentType =
      headers.get("content-type") ||
      blob.type ||
      (payload.format === "PDF"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    return { blob, fileName, contentType, sha256 };
  },
};

