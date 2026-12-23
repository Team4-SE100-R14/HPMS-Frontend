import type {
  AiReportChannel,
  AiReportDetailResponse,
  AiReportDownloadResponse,
  AiReportRecipientRequest,
  AiReportRecipientResponse,
  AiReportTriggerQuery,
  AiReportTriggerResponse,
  MonthlyMetricsReportResponse,
  ParsedAiInsightFull,
} from "@/types/analytics";
import { ApiError } from "./apiError";
import { httpClient } from "./httpClient";

const ANALYTICS_BASE = "/v1/analytics";
const AI_REPORT_BASE = `${ANALYTICS_BASE}/ai-report`;

export const AI_REPORT_DEFAULT_MONTHS_COUNT = 3;
export const AI_REPORT_MIN_MONTHS_COUNT = 1;
export const AI_REPORT_MAX_MONTHS_COUNT = 12;

export const AI_REPORT_DEFAULT_TOP_DISEASES = 5;
export const AI_REPORT_MIN_TOP_DISEASES = 1;
export const AI_REPORT_MAX_TOP_DISEASES = 15;

export const AI_REPORT_RECIPIENT_DESTINATION_MAX_LENGTH = 255;
export const AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH = 120;

export const AI_REPORT_COOLDOWN_MINUTES = 15;
export const AI_REPORT_COOLDOWN_MS = AI_REPORT_COOLDOWN_MINUTES * 60 * 1000;

export const AI_REPORT_DISCLAIMER =
  "TUYÊN BỐ MIỄN TRỪ TRÁCH NHIỆM AI: Bản tóm tắt này được tạo tự động bởi Trí tuệ nhân tạo chỉ phục vụ tham khảo điều hành cấp quản trị. Nội dung không thay thế báo cáo lâm sàng, kế toán hoặc kiểm toán chính thức. Quản trị viên cần đối chiếu các số liệu trích dẫn với báo cáo gốc trước khi ra quyết định vận hành.";

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const TELEGRAM_CHAT_ID_PATTERN = /^-?\d{4,20}$/;
const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function getHospitalYearMonthParts(now: Date = new Date()): {
  year: number;
  month: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  const year = Number(
    parts.find((p) => p.type === "year")?.value ?? now.getFullYear(),
  );
  const month = Number(
    parts.find((p) => p.type === "month")?.value ?? now.getMonth() + 1,
  );
  return { year, month };
}

export function formatYearMonth(year: number, month: number): string {
  const zeroBased = year * 12 + (month - 1);
  const normalizedYear = Math.floor(zeroBased / 12);
  const normalizedMonth = (((zeroBased % 12) + 12) % 12) + 1;
  return `${String(normalizedYear).padStart(4, "0")}-${String(normalizedMonth).padStart(2, "0")}`;
}

export function getCurrentHospitalMonth(now: Date = new Date()): string {
  const { year, month } = getHospitalYearMonthParts(now);
  return formatYearMonth(year, month);
}

/**
 * Default evaluation month matches Backend (`currentMonth.minusMonths(1)` in `Asia/Ho_Chi_Minh`).
 */
export function getDefaultAiReportMonth(now: Date = new Date()): string {
  const { year, month } = getHospitalYearMonthParts(now);
  return formatYearMonth(year, month - 1);
}

/**
 * Returns `count` recent months (`YYYY-MM`), newest first, starting from the current hospital month.
 */
export function getRecentAiReportMonths(
  count = 6,
  now: Date = new Date(),
): string[] {
  const { year, month } = getHospitalYearMonthParts(now);
  const safeCount = Math.max(1, Math.min(24, Math.floor(count)));
  return Array.from({ length: safeCount }, (_, offset) =>
    formatYearMonth(year, month - offset),
  );
}

/**
 * Returns `monthsCount` consecutive months ending at `endMonth`, newest first (`T, T-1, ...`).
 */
export function getComparisonMonthRange(
  endMonth: string,
  monthsCount = AI_REPORT_DEFAULT_MONTHS_COUNT,
): string[] {
  if (!YEAR_MONTH_PATTERN.test(endMonth)) {
    return [endMonth];
  }
  const [yearStr, monthStr] = endMonth.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const safeCount = Math.max(
    AI_REPORT_MIN_MONTHS_COUNT,
    Math.min(AI_REPORT_MAX_MONTHS_COUNT, Math.floor(monthsCount)),
  );
  return Array.from({ length: safeCount }, (_, offset) =>
    formatYearMonth(year, month - offset),
  );
}

export function formatMonthLabelVi(yearMonth: string): string {
  if (!YEAR_MONTH_PATTERN.test(yearMonth)) {
    return yearMonth;
  }
  const [year, month] = yearMonth.split("-");
  return `Tháng ${Number(month)}/${year}`;
}

export function formatCooldownRemaining(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function isSafeAiReportDownloadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function validateAiReportRecipientInput(
  channel: AiReportChannel,
  destination: string,
  label?: string,
): string | null {
  const trimmed = destination.trim();
  if (!trimmed) {
    return channel === "EMAIL"
      ? "Vui lòng nhập địa chỉ email người nhận."
      : "Vui lòng nhập Telegram Chat ID.";
  }
  if (trimmed.length > AI_REPORT_RECIPIENT_DESTINATION_MAX_LENGTH) {
    return `Địa chỉ người nhận không được vượt quá ${AI_REPORT_RECIPIENT_DESTINATION_MAX_LENGTH} ký tự.`;
  }
  if (label && label.trim().length > AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH) {
    return `Nhãn mô tả không được vượt quá ${AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH} ký tự.`;
  }
  if (channel === "EMAIL") {
    if (!EMAIL_PATTERN.test(trimmed)) {
      return "Địa chỉ email không đúng định dạng.";
    }
    return null;
  }
  if (!TELEGRAM_CHAT_ID_PATTERN.test(trimmed)) {
    return "Telegram Chat ID phải gồm 4–20 chữ số (có thể bắt đầu bằng dấu '-' cho nhóm).";
  }
  return null;
}

/**
 * Parse `aiInsightFull` returned by Bedrock callback (`{ executive_summary, highlights, alerts }`),
 * gracefully falling back to plain text if the backend stores non-JSON narrative text.
 */
export function parseAiInsightFull(
  raw: string | null | undefined,
): ParsedAiInsightFull {
  if (!raw || !raw.trim()) {
    return {
      executiveSummary: null,
      highlights: [],
      alerts: [],
      rawText: null,
    };
  }

  const trimmed = raw.trim();
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const executiveSummary =
        typeof record.executive_summary === "string" &&
        record.executive_summary.trim()
          ? record.executive_summary.trim()
          : typeof record.executiveSummary === "string" &&
              record.executiveSummary.trim()
            ? record.executiveSummary.trim()
            : null;
      const highlights = Array.isArray(record.highlights)
        ? record.highlights
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean)
        : [];
      const alerts = Array.isArray(record.alerts)
        ? record.alerts
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean)
        : [];

      if (executiveSummary || highlights.length > 0 || alerts.length > 0) {
        return {
          executiveSummary,
          highlights,
          alerts,
          rawText: null,
        };
      }
    }
  } catch {
    // Plain-text / markdown narrative fallback.
  }

  return {
    executiveSummary: null,
    highlights: [],
    alerts: [],
    rawText: trimmed,
  };
}

export const aiReportService = {
  getMonthlyData(
    params?: { months?: string[]; topDiseases?: number },
    options?: { signal?: AbortSignal },
  ): Promise<MonthlyMetricsReportResponse> {
    return httpClient.get<MonthlyMetricsReportResponse>(
      `${ANALYTICS_BASE}/monthly-data`,
      {
        query: {
          months:
            params?.months && params.months.length > 0
              ? params.months
              : undefined,
          topDiseases: params?.topDiseases,
        },
        signal: options?.signal,
      },
    );
  },

  triggerAiReport(
    params?: AiReportTriggerQuery,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportTriggerResponse> {
    const month = params?.month?.trim() || undefined;
    const compareMonth = params?.compareMonth?.trim() || undefined;
    return httpClient.post<AiReportTriggerResponse>(
      `${AI_REPORT_BASE}/trigger`,
      undefined,
      {
        query: {
          month,
          monthsCount: params?.monthsCount,
          topDiseases: params?.topDiseases,
          compareMonth,
          compareMonthsCount: compareMonth
            ? params?.compareMonthsCount
            : undefined,
        },
        signal: options?.signal,
      },
    );
  },

  getAiReportByMonth(
    month: string,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportDetailResponse> {
    return httpClient.get<AiReportDetailResponse>(AI_REPORT_BASE, {
      query: { month: month.trim() },
      signal: options?.signal,
    });
  },

  async findAiReportByMonth(
    month: string,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportDetailResponse | null> {
    try {
      return await aiReportService.getAiReportByMonth(month, options);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.errorCode === "RPT_012")
      ) {
        return null;
      }
      throw error;
    }
  },

  getAiReportById(
    reportId: string,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportDetailResponse> {
    return httpClient.get<AiReportDetailResponse>(
      `${AI_REPORT_BASE}/${encodeURIComponent(reportId)}`,
      {
        signal: options?.signal,
      },
    );
  },

  getAiReportDownloadUrl(
    reportId: string,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportDownloadResponse> {
    return httpClient.get<AiReportDownloadResponse>(
      `${AI_REPORT_BASE}/${encodeURIComponent(reportId)}/download`,
      {
        signal: options?.signal,
      },
    );
  },

  listRecipients(options?: {
    signal?: AbortSignal;
  }): Promise<AiReportRecipientResponse[]> {
    return httpClient.get<AiReportRecipientResponse[]>(
      `${AI_REPORT_BASE}/recipients`,
      {
        signal: options?.signal,
      },
    );
  },

  createRecipient(
    request: AiReportRecipientRequest,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportRecipientResponse> {
    return httpClient.post<AiReportRecipientResponse>(
      `${AI_REPORT_BASE}/recipients`,
      {
        channel: request.channel,
        destination: request.destination.trim(),
        label: request.label?.trim() || null,
        active: request.active ?? true,
      },
      {
        signal: options?.signal,
      },
    );
  },

  updateRecipient(
    recipientId: string,
    request: AiReportRecipientRequest,
    options?: { signal?: AbortSignal },
  ): Promise<AiReportRecipientResponse> {
    return httpClient.put<AiReportRecipientResponse>(
      `${AI_REPORT_BASE}/recipients/${encodeURIComponent(recipientId)}`,
      {
        channel: request.channel,
        destination: request.destination.trim(),
        label: request.label?.trim() || null,
        active: request.active,
      },
      {
        signal: options?.signal,
      },
    );
  },

  deleteRecipient(
    recipientId: string,
    options?: { signal?: AbortSignal },
  ): Promise<void> {
    return httpClient.delete<void>(
      `${AI_REPORT_BASE}/recipients/${encodeURIComponent(recipientId)}`,
      {
        signal: options?.signal,
      },
    );
  },
};
