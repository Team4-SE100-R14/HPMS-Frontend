import type { PaginationMeta } from "@/types/common";
import type {
  AbortUploadRequest,
  AdminParaclinicalServiceResponse,
  AttachmentDownloadResponse,
  BackendParaclinicalServiceType,
  BackendParaclinicalStatus,
  CompleteUploadRequest,
  CreateParaclinicalOrderRequest,
  CreateParaclinicalServiceRequest,
  InitiateUploadRequest,
  InitiateUploadResponse,
  MediaAttachmentResponse,
  OrderCompletedNotification,
  ParaclinicalDetailUpdateResponse,
  ParaclinicalOrderResponse,
  ParaclinicalServiceResponse,
  SaveResultRequest,
  UpdateParaclinicalServiceRequest,
  UploadedPartRequest,
  WorklistItemResponse,
} from "@/types/paraclinical";
import type {
  LabMetricTemplate,
  MetricEvaluationFlag,
} from "@/utils/paraclinicalCatalog";
import { evaluateMetricFlag } from "@/utils/paraclinicalCatalog";
import { invalidateApiCachePrefix } from "./apiCache";
import { ApiError } from "./apiError";
import { httpClient } from "./httpClient";
import {
  connectSse,
  type SseConnectionState,
  type SseSubscription,
} from "./sseClient";

const PARACLINICAL_BASE = "/v1/paraclinical";
const ADMIN_PARACLINICAL_SERVICES_BASE = "/v1/admin/paraclinical-services";

const SERVICE_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,49}$/;
export const SERVICE_CODE_MAX_LENGTH = 50;
export const SERVICE_NAME_MAX_LENGTH = 255;
export const SERVICE_DESCRIPTION_MAX_LENGTH = 2000;

export interface AdminParaclinicalServiceFilter {
  activeOnly?: boolean;
  type?: BackendParaclinicalServiceType;
  q?: string;
}

export function validateAdminParaclinicalServiceForm(
  input: {
    serviceCode?: string;
    serviceName: string;
    serviceType: string;
    description?: string;
  },
  mode: "create" | "edit",
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (mode === "create") {
    const code = (input.serviceCode ?? "").trim();
    if (!code) {
      errors.serviceCode = "Mã dịch vụ không được để trống.";
    } else if (code.length < 2 || code.length > SERVICE_CODE_MAX_LENGTH) {
      errors.serviceCode = `Mã dịch vụ phải từ 2 đến ${SERVICE_CODE_MAX_LENGTH} ký tự.`;
    } else if (!SERVICE_CODE_RE.test(code)) {
      errors.serviceCode =
        "Mã dịch vụ chỉ được chứa chữ cái, số và các ký tự '.', '_', '-'.";
    }
  }

  const name = input.serviceName.trim();
  if (!name) {
    errors.serviceName = "Tên dịch vụ không được để trống.";
  } else if (name.length < 2 || name.length > SERVICE_NAME_MAX_LENGTH) {
    errors.serviceName = `Tên dịch vụ phải từ 2 đến ${SERVICE_NAME_MAX_LENGTH} ký tự.`;
  }

  if (input.serviceType !== "LABORATORY" && input.serviceType !== "IMAGING") {
    errors.serviceType =
      "Vui lòng chọn loại dịch vụ: Xét nghiệm hoặc Chẩn đoán hình ảnh.";
  }

  const description = (input.description ?? "").trim();
  if (description.length > SERVICE_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Mô tả dịch vụ tối đa ${SERVICE_DESCRIPTION_MAX_LENGTH} ký tự.`;
  }

  return errors;
}

export function formatParaclinicalStatusLabel(
  status: BackendParaclinicalStatus,
): string {
  switch (status) {
    case "PENDING":
      return "Chờ thực hiện";
    case "PROCESSING":
      return "Đang thực hiện";
    case "COMPLETED":
      return "Đã hoàn tất";
  }
}

export const PARACLINICAL_ORDER_COMPLETED_EVENT =
  "paraclinical-order-completed";

const METRIC_FLAG_TEXT_MAP: Readonly<
  Partial<Record<MetricEvaluationFlag, string>>
> = {
  high: "Cao",
  low: "Thấp",
  normal: "Bình thường",
};

export interface QuantitativeMetricsBuildResult {
  text: string;
  insertedCount: number;
  invalidLabel?: string;
}

/**
 * Format only entered lab metrics into quantitative summary lines, rejecting invalid numeric inputs.
 */
export function buildQuantitativeMetricsResult(
  templates: LabMetricTemplate[],
  values: Record<string, string>,
  maxLength = 2000,
): QuantitativeMetricsBuildResult {
  const lines: string[] = [];

  for (const row of templates) {
    const raw = (values[row.key] ?? "").trim();
    const flag = evaluateMetricFlag(raw, row.min, row.max);
    if (flag === "empty") {
      continue;
    }
    if (flag === "invalid") {
      return { text: "", insertedCount: 0, invalidLabel: row.label };
    }
    const unitPart = row.unit ? ` ${row.unit}` : "";
    const statusLabel = METRIC_FLAG_TEXT_MAP[flag];
    const flagSuffix = statusLabel ? ` [${statusLabel}]` : "";
    lines.push(
      `${row.label}: ${raw}${unitPart} (Tham chiếu: ${row.range})${flagSuffix}`,
    );
  }

  return {
    text: lines.join("\n").slice(0, maxLength),
    insertedCount: lines.length,
  };
}

export interface WorklistQueryParams {
  type?: BackendParaclinicalServiceType;
  status?: BackendParaclinicalStatus;
  mine?: boolean;
  page?: number;
  size?: number;
}

export interface WorklistPageResult {
  items: WorklistItemResponse[];
  meta: PaginationMeta;
}

export interface UploadProgress {
  uploadedBytes: number;
  totalBytes: number;
  completedParts: number;
  totalParts: number;
  percent: number;
}

export interface UploadAttachmentOptions {
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
  uploadFetch?: typeof fetch;
}

const EXTENSION_MIME_MAP: Readonly<Record<string, string>> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".dcm": "application/dicom",
};

const MIME_ALIAS_MAP: Readonly<Record<string, string>> = {
  "application/pdf": "application/pdf",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/png": "image/png",
  "application/dicom": "application/dicom",
};

/**
 * Determine and validate an allowed paraclinical MIME type matching backend `MediaFormat`.
 */
export function inferParaclinicalContentType(
  file: Pick<File, "name" | "type">,
): string | null {
  const lowerName = file.name.trim().toLowerCase();
  const matchedEntry = Object.entries(EXTENSION_MIME_MAP).find(([ext]) =>
    lowerName.endsWith(ext),
  );
  if (!matchedEntry) {
    return null;
  }
  const expectedMime = matchedEntry[1];
  const rawType = file.type.split(";", 1)[0].trim().toLowerCase();
  if (!rawType || rawType === "application/octet-stream") {
    return expectedMime;
  }
  const normalizedDeclared = MIME_ALIAS_MAP[rawType];
  if (!normalizedDeclared || normalizedDeclared !== expectedMime) {
    return null;
  }
  return expectedMime;
}

function createAbortError(): DOMException {
  return new DOMException("Đã hủy tải tệp lên.", "AbortError");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

async function putDirectToPresignedUrl(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  signal: AbortSignal | undefined,
  uploadFetch: typeof fetch,
): Promise<Response> {
  throwIfAborted(signal);
  const response = await uploadFetch(url, {
    method: "PUT",
    headers,
    body,
    credentials: "omit",
    signal,
  });

  if (!response.ok) {
    throw new ApiError({
      status: response.status,
      errorCode: null,
      message: `Tải tệp lên kho lưu trữ thất bại (HTTP ${response.status}).`,
    });
  }
  return response;
}

export const paraclinicalService = {
  async getWorklist(
    params: WorklistQueryParams = {},
  ): Promise<WorklistPageResult> {
    const envelope = await httpClient.requestEnvelope<WorklistItemResponse[]>(
      `${PARACLINICAL_BASE}/worklist`,
      {
        query: {
          type: params.type,
          status: params.status,
          mine: params.mine ? "true" : undefined,
          page: params.page ?? 0,
          size: params.size ?? 20,
        },
      },
    );

    const items = Array.isArray(envelope.data) ? envelope.data : [];
    const meta: PaginationMeta = envelope.pagination ?? {
      page: params.page ?? 0,
      size: params.size ?? 20,
      totalElements: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / (params.size ?? 20))),
      hasNext: false,
      hasPrevious: false,
    };

    return { items, meta };
  },

  getDetail(
    detailId: string,
    options?: { signal?: AbortSignal },
  ): Promise<ParaclinicalDetailUpdateResponse> {
    return httpClient.get<ParaclinicalDetailUpdateResponse>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}`,
      { signal: options?.signal },
    );
  },

  acceptDetail(detailId: string): Promise<ParaclinicalDetailUpdateResponse> {
    return httpClient.post<ParaclinicalDetailUpdateResponse>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/accept`,
    );
  },

  saveResult(
    detailId: string,
    payload: SaveResultRequest,
  ): Promise<ParaclinicalDetailUpdateResponse> {
    return httpClient.post<ParaclinicalDetailUpdateResponse>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/result`,
      payload,
    );
  },

  listServices(
    options?: { signal?: AbortSignal },
  ): Promise<ParaclinicalServiceResponse[]> {
    return httpClient.get<ParaclinicalServiceResponse[]>(
      `${PARACLINICAL_BASE}/services`,
      { signal: options?.signal },
    );
  },

  listAdminServices(
    params: AdminParaclinicalServiceFilter = {},
    options?: { signal?: AbortSignal },
  ): Promise<AdminParaclinicalServiceResponse[]> {
    return httpClient.get<AdminParaclinicalServiceResponse[]>(
      ADMIN_PARACLINICAL_SERVICES_BASE,
      {
        query: {
          activeOnly: params.activeOnly ? "true" : undefined,
          type: params.type,
          q: params.q?.trim() || undefined,
        },
        signal: options?.signal,
        cache: "no-store",
      },
    );
  },

  async createAdminService(
    payload: CreateParaclinicalServiceRequest,
  ): Promise<AdminParaclinicalServiceResponse> {
    const created = await httpClient.post<AdminParaclinicalServiceResponse>(
      ADMIN_PARACLINICAL_SERVICES_BASE,
      {
        ...payload,
        serviceCode: payload.serviceCode.trim().toUpperCase(),
        serviceName: payload.serviceName.trim(),
        description: payload.description?.trim() || null,
      },
    );
    invalidateApiCachePrefix(`${PARACLINICAL_BASE}/services`);
    return created;
  },

  async updateAdminService(
    serviceCode: string,
    payload: UpdateParaclinicalServiceRequest,
  ): Promise<AdminParaclinicalServiceResponse> {
    const updated = await httpClient.patch<AdminParaclinicalServiceResponse>(
      `${ADMIN_PARACLINICAL_SERVICES_BASE}/${encodeURIComponent(serviceCode.trim())}`,
      payload,
    );
    invalidateApiCachePrefix(`${PARACLINICAL_BASE}/services`);
    return updated;
  },

  createOrder(
    encounterId: string,
    payload: CreateParaclinicalOrderRequest,
    idempotencyKey?: string,
  ): Promise<ParaclinicalOrderResponse> {
    const cleanKey = idempotencyKey?.trim();
    return httpClient.post<ParaclinicalOrderResponse>(
      `/v1/encounters/${encodeURIComponent(encounterId.trim())}/paraclinical-orders`,
      payload,
      cleanKey
        ? { headers: { "Idempotency-Key": cleanKey } }
        : undefined,
    );
  },

  async listOrders(
    encounterId: string,
    options?: { signal?: AbortSignal },
  ): Promise<ParaclinicalOrderResponse[]> {
    const items = await httpClient.get<ParaclinicalOrderResponse[]>(
      `/v1/encounters/${encodeURIComponent(encounterId.trim())}/paraclinical-orders`,
      { signal: options?.signal },
    );
    return Array.isArray(items) ? items : [];
  },

  getOrder(
    encounterId: string,
    orderId: string,
    options?: { signal?: AbortSignal },
  ): Promise<ParaclinicalOrderResponse> {
    return httpClient.get<ParaclinicalOrderResponse>(
      `/v1/encounters/${encodeURIComponent(encounterId.trim())}/paraclinical-orders/${encodeURIComponent(orderId.trim())}`,
      { signal: options?.signal },
    );
  },

  acknowledgeOrder(
    encounterId: string,
    orderId: string,
  ): Promise<ParaclinicalOrderResponse> {
    return httpClient.post<ParaclinicalOrderResponse>(
      `/v1/encounters/${encodeURIComponent(encounterId.trim())}/paraclinical-orders/${encodeURIComponent(orderId.trim())}/acknowledge`,
    );
  },

  initiateUpload(
    detailId: string,
    payload: InitiateUploadRequest,
    options?: { signal?: AbortSignal },
  ): Promise<InitiateUploadResponse> {
    return httpClient.post<InitiateUploadResponse>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/attachments/initiate`,
      payload,
      { signal: options?.signal },
    );
  },

  completeUpload(
    detailId: string,
    payload: CompleteUploadRequest,
    options?: { signal?: AbortSignal },
  ): Promise<MediaAttachmentResponse> {
    return httpClient.post<MediaAttachmentResponse>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/attachments/complete`,
      payload,
      { signal: options?.signal },
    );
  },

  abortUpload(detailId: string, payload: AbortUploadRequest): Promise<void> {
    return httpClient.post<void>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/attachments/abort`,
      payload,
    );
  },

  deleteAttachment(detailId: string, attachmentId: string): Promise<void> {
    return httpClient.delete<void>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/attachments/${encodeURIComponent(attachmentId)}`,
    );
  },

  getAttachmentDownloadUrl(
    detailId: string,
    attachmentId: string,
  ): Promise<AttachmentDownloadResponse> {
    return httpClient.get<AttachmentDownloadResponse>(
      `${PARACLINICAL_BASE}/details/${encodeURIComponent(detailId)}/attachments/${encodeURIComponent(attachmentId)}/download-url`,
    );
  },

  /**
   * Execute full S3 presigned upload flow (SINGLE or MULTIPART) with abort cleanup.
   */
  async uploadAttachment(
    detailId: string,
    file: File,
    options: UploadAttachmentOptions = {},
  ): Promise<MediaAttachmentResponse> {
    const contentType = inferParaclinicalContentType(file);
    if (!contentType) {
      throw new ApiError({
        status: 422,
        errorCode: "CLS_012",
        message:
          "Định dạng tệp không được hỗ trợ. Chỉ nhận tệp PDF, JPEG, PNG và ảnh DICOM (.dcm).",
      });
    }
    if (file.size <= 0) {
      throw new ApiError({
        status: 400,
        errorCode: "SYS_002",
        message: "Tệp đính kèm không được rỗng.",
      });
    }

    throwIfAborted(options.signal);
    const uploadFetch = options.uploadFetch ?? globalThis.fetch;

    const initiated = await paraclinicalService.initiateUpload(
      detailId,
      {
        fileName: file.name,
        contentType,
        sizeBytes: file.size,
      },
      { signal: options.signal },
    );

    if (initiated.mode === "SINGLE") {
      if (!initiated.url) {
        throw new ApiError({
          status: 500,
          errorCode: "SYS_001",
          message: "Máy chủ không cấp đường dẫn tải tệp lên.",
        });
      }

      options.onProgress?.({
        uploadedBytes: 0,
        totalBytes: file.size,
        completedParts: 0,
        totalParts: 1,
        percent: 0,
      });

      await putDirectToPresignedUrl(
        initiated.url,
        file,
        initiated.headers ?? {},
        options.signal,
        uploadFetch,
      );

      options.onProgress?.({
        uploadedBytes: file.size,
        totalBytes: file.size,
        completedParts: 1,
        totalParts: 1,
        percent: 99,
      });

      throwIfAborted(options.signal);
      const attached = await paraclinicalService.completeUpload(
        detailId,
        {
          key: initiated.key,
          originalFileName: file.name,
          uploadId: null,
          parts: null,
        },
        { signal: options.signal },
      );

      options.onProgress?.({
        uploadedBytes: file.size,
        totalBytes: file.size,
        completedParts: 1,
        totalParts: 1,
        percent: 100,
      });

      return attached;
    }

    // MULTIPART upload
    const uploadId = initiated.uploadId;
    if (
      !uploadId ||
      !initiated.parts ||
      initiated.parts.length === 0 ||
      initiated.partSizeBytes <= 0
    ) {
      throw new ApiError({
        status: 500,
        errorCode: "SYS_001",
        message: "Máy chủ không cấp đủ thông tin tải lên nhiều phần.",
      });
    }

    const totalParts = initiated.parts.length;
    let uploadedBytes = 0;
    const completedParts: UploadedPartRequest[] = [];

    options.onProgress?.({
      uploadedBytes: 0,
      totalBytes: file.size,
      completedParts: 0,
      totalParts,
      percent: 0,
    });

    try {
      const sortedParts = [...initiated.parts].sort(
        (a, b) => a.partNumber - b.partNumber,
      );

      for (const part of sortedParts) {
        throwIfAborted(options.signal);
        const start = (part.partNumber - 1) * initiated.partSizeBytes;
        const end = Math.min(file.size, start + initiated.partSizeBytes);
        const chunk = file.slice(start, end);

        const response = await putDirectToPresignedUrl(
          part.url,
          chunk,
          {},
          options.signal,
          uploadFetch,
        );

        const eTag =
          response.headers.get("ETag") ?? response.headers.get("etag");
        if (!eTag || !eTag.trim()) {
          throw new ApiError({
            status: 502,
            errorCode: null,
            message:
              "Không đọc được mã xác nhận phần tải lên (ETag) từ máy chủ lưu trữ.",
          });
        }

        completedParts.push({
          partNumber: part.partNumber,
          eTag: eTag.trim(),
        });
        uploadedBytes += chunk.size;

        options.onProgress?.({
          uploadedBytes,
          totalBytes: file.size,
          completedParts: completedParts.length,
          totalParts,
          percent: Math.min(
            99,
            Math.round((uploadedBytes / file.size) * 100),
          ),
        });
      }

      throwIfAborted(options.signal);
      const attached = await paraclinicalService.completeUpload(
        detailId,
        {
          key: initiated.key,
          originalFileName: file.name,
          uploadId,
          parts: completedParts,
        },
        { signal: options.signal },
      );

      options.onProgress?.({
        uploadedBytes: file.size,
        totalBytes: file.size,
        completedParts: totalParts,
        totalParts,
        percent: 100,
      });

      return attached;
    } catch (error) {
      await paraclinicalService
        .abortUpload(detailId, {
          key: initiated.key,
          uploadId,
        })
        .catch(() => {});
      throw error;
    }
  },

  /**
   * Subscribe to doctor-side `paraclinical-order-completed` SSE events via fetch-based client.
   */
  subscribeOrderCompletedEvents(options: {
    onOrderCompleted: (notification: OrderCompletedNotification) => void;
    onStateChange?: (state: SseConnectionState) => void;
    onError?: (error: ApiError) => void;
    fetchImpl?: typeof fetch;
  }): SseSubscription {
    return connectSse({
      path: `${PARACLINICAL_BASE}/events`,
      onStateChange: options.onStateChange,
      onError: options.onError,
      fetchImpl: options.fetchImpl,
      onEvent: (event) => {
        if (event.event !== PARACLINICAL_ORDER_COMPLETED_EVENT) {
          return;
        }
        try {
          const parsed = JSON.parse(event.data) as Partial<OrderCompletedNotification>;
          if (
            typeof parsed.orderId === "string" &&
            typeof parsed.encounterId === "string" &&
            typeof parsed.completedAt === "string"
          ) {
            options.onOrderCompleted({
              orderId: parsed.orderId,
              encounterId: parsed.encounterId,
              completedAt: parsed.completedAt,
            });
          }
        } catch {
          // Ignore malformed event payloads.
        }
      },
    });
  },
};

export default paraclinicalService;
