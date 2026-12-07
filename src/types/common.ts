/**
 * ==============================================================================
 * Common & Infrastructure Types
 * Aligned with Backend: com.hpms.dto.response & com.hpms.exception
 * ==============================================================================
 */

/**
 * Standard uniform response envelope for HPMS APIs.
 * Matches backend `com.hpms.dto.response.BaseResponse<T>`.
 */
export interface BaseResponse<T = void> {
  timestamp: string;
  status: number;
  success: boolean;
  errorCode?: string | null;
  message?: string | null;
  data?: T;
  pagination?: PaginationMeta | null;
}

/**
 * Uniform pagination metadata for paginated list endpoints.
 * Matches backend `com.hpms.dto.response.PaginationMeta`.
 */
export interface PaginationMeta {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

/**
 * Common query parameters for paginated API requests.
 */
export interface PaginationParams {
  page?: number;
  size?: number;
  sortBy?: string;
  sortDirection?: "ASC" | "DESC" | "asc" | "desc";
  keyword?: string;
}

/**
 * System-level technical and infrastructure error codes.
 * Matches backend `com.hpms.exception.SystemErrorCode`.
 */
export const SystemErrorCode = {
  INTERNAL_ERROR: "SYS_001",
  VALIDATION_ERROR: "SYS_002",
  RESOURCE_NOT_FOUND: "SYS_003",
  METHOD_NOT_ALLOWED: "SYS_004",
  DATABASE_ERROR: "SYS_005",
  INVALID_PARAMETER: "SYS_006",
  RESOURCE_CONFLICT: "SYS_007",
  UNAUTHORIZED: "SYS_008",
  FORBIDDEN: "SYS_009",
  RATE_LIMIT_EXCEEDED: "SYS_010",
  MALFORMED_REQUEST: "SYS_011",
  UNSUPPORTED_MEDIA_TYPE: "SYS_012",
  STORAGE_UNAVAILABLE: "SYS_013",
} as const;

export type SystemErrorCodeType = (typeof SystemErrorCode)[keyof typeof SystemErrorCode];

/**
 * ISO 8601 formatted date string (e.g., 'YYYY-MM-DD').
 */
export type ISODateString = string;

/**
 * ISO 8601 formatted timestamp string (e.g., 'YYYY-MM-DDTHH:mm:ssZ').
 */
export type ISODateTimeString = string;

