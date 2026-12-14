import type {
  AuditLogDetail,
  AuditLogItem,
  AuditLogSearchQuery,
  AuditLogSearchResult,
} from "@/types/analytics";
import type { PaginationMeta } from "@/types/common";
import { ApiError } from "./apiError";
import { httpClient } from "./httpClient";

const AUDIT_LOGS_BASE = "/v1/reports/audit-logs";

export const AUDIT_DEFAULT_PAGE_SIZE = 20;
export const AUDIT_MAX_PAGE_SIZE = 200;
export const AUDIT_ENTITY_MAX_LENGTH = 100;
export const AUDIT_ACTOR_OR_TARGET_MAX_LENGTH = 50;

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

/**
 * Audit trail query service (UC-REPORT-05, ADMIN-only).
 */
export const auditLogService = {
  async searchAuditLogs(
    params: AuditLogSearchQuery,
    options?: { signal?: AbortSignal },
  ): Promise<AuditLogSearchResult> {
    const rawPage = params.page ?? 0;
    const rawSize = params.size ?? AUDIT_DEFAULT_PAGE_SIZE;
    const page = Number.isFinite(rawPage) ? Math.max(0, Math.floor(rawPage)) : 0;
    const size = Number.isFinite(rawSize)
      ? Math.min(AUDIT_MAX_PAGE_SIZE, Math.max(1, Math.floor(rawSize)))
      : AUDIT_DEFAULT_PAGE_SIZE;

    const envelope = await httpClient.requestEnvelope<AuditLogItem[]>(
      AUDIT_LOGS_BASE,
      {
        method: "GET",
        query: {
          from: params.from.trim(),
          to: params.to.trim(),
          actor: trimToUndefined(params.actor),
          actionType: trimToUndefined(params.actionType),
          dataEntity: trimToUndefined(params.dataEntity),
          targetId: trimToUndefined(params.targetId),
          outcome: trimToUndefined(params.outcome),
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
      message: envelope.message ?? null,
    };
  },

  async getAuditLogDetail(
    logId: string,
    options?: { signal?: AbortSignal },
  ): Promise<AuditLogDetail> {
    const trimmedId = logId.trim();
    if (!trimmedId) {
      throw new ApiError({
        status: 400,
        errorCode: "SYS_006",
        message: "Mã bản ghi nhật ký không hợp lệ.",
      });
    }
    return httpClient.get<AuditLogDetail>(
      `${AUDIT_LOGS_BASE}/${encodeURIComponent(trimmedId)}`,
      {
        signal: options?.signal,
      },
    );
  },
};

