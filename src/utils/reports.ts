import { ApiError, ERROR_CODE_MESSAGES, getErrorMessage } from "@/services/apiError";
import type {
  EncounterOutcomeCode,
  ReportAgeGroup,
  ReportDdiSeverity,
  ReportGender,
} from "@/types/analytics";
import {
  formatAuditTimestamp,
  getDefaultAuditDateRange,
  getHospitalTodayIso,
  shiftIsoDate,
  validateAuditDateRange,
} from "@/utils/auditLog";

export { formatAuditTimestamp, getHospitalTodayIso, shiftIsoDate };

export function getDefaultReportDateRange(
  days = 30,
  now: Date = new Date(),
): { from: string; to: string } {
  return getDefaultAuditDateRange(days, now);
}

export function validateReportDateRange(
  from: string,
  to: string,
  today: string = getHospitalTodayIso(),
): string | null {
  return validateAuditDateRange(from, to, today);
}

export const AGE_GROUP_LABELS: Readonly<Record<ReportAgeGroup, string>> = {
  UNDER_18: "Dưới 18 tuổi",
  AGE_18_39: "18 – 39 tuổi",
  AGE_40_59: "40 – 59 tuổi",
  AGE_60_PLUS: "Từ 60 tuổi trở lên",
};

export const AGE_GROUP_OPTIONS: ReadonlyArray<{
  value: ReportAgeGroup;
  label: string;
}> = (Object.keys(AGE_GROUP_LABELS) as ReportAgeGroup[]).map((value) => ({
  value,
  label: AGE_GROUP_LABELS[value],
}));

export const GENDER_LABELS: Readonly<Record<ReportGender, string>> = {
  MALE: "Nam",
  FEMALE: "Nữ",
  OTHER: "Khác",
};

export const GENDER_OPTIONS: ReadonlyArray<{
  value: ReportGender;
  label: string;
}> = (Object.keys(GENDER_LABELS) as ReportGender[]).map((value) => ({
  value,
  label: GENDER_LABELS[value],
}));

export const OUTCOME_META: Readonly<
  Record<
    EncounterOutcomeCode,
    { label: string; stroke: string; dotClass: string }
  >
> = {
  OUTPATIENT_COMPLETED: {
    label: "Khám xong, cho về kê đơn",
    stroke: "var(--color-cta)",
    dotClass: "bg-cta",
  },
  INPATIENT_ADMISSION: {
    label: "Chỉ định nhập viện",
    stroke: "var(--color-brand-primary)",
    dotClass: "bg-brand-primary",
  },
  TRANSFER_OUT: {
    label: "Chuyển viện",
    stroke: "var(--color-sptt-yellow-border)",
    dotClass: "bg-sptt-yellow-border",
  },
  UNCLASSIFIED: {
    label: "Chưa phân loại",
    stroke: "var(--color-bed-maintenance-border)",
    dotClass: "bg-bed-maintenance-border",
  },
};

export const DDI_SEVERITY_META: Readonly<
  Record<
    ReportDdiSeverity,
    { label: string; barColor: string; badgeClass: string }
  >
> = {
  SEVERE: {
    label: "Nghiêm trọng",
    barColor: "bg-sptt-red-border",
    badgeClass: "border-critical-border bg-critical-bg text-critical-text",
  },
  MODERATE: {
    label: "Trung bình",
    barColor: "bg-sptt-yellow-border",
    badgeClass: "border-warning/30 bg-warning-bg text-warning",
  },
  MILD: {
    label: "Nhẹ",
    barColor: "bg-brand-primary",
    badgeClass: "border-info/25 bg-info-bg text-info",
  },
};

export const BED_RELEASE_REASON_LABELS: Readonly<Record<string, string>> = {
  DISCHARGE: "Xuất viện",
  BED_TRANSFER: "Chuyển giường",
};

export function formatBedReleaseReason(reason: string | null | undefined): string {
  const trimmed = reason?.trim();
  if (!trimmed) return "—";
  return BED_RELEASE_REASON_LABELS[trimmed] ?? trimmed;
}

export function formatIntegerVi(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return Math.round(value).toLocaleString("vi-VN");
}

export function formatPercentVi(
  value: number | null | undefined,
  decimals = 1,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(decimals).replace(".", ",")}%`;
}

export function formatDaysVi(
  value: number | null | undefined,
  decimals = 1,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(decimals).replace(".", ",")} ngày`;
}

export function parseContentDispositionFileName(
  header: string | null,
  fallback: string,
): string {
  if (!header) return fallback;

  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ""));
      const base = decoded.split(/[/\\]/).pop()?.trim();
      if (base) return base;
    } catch {
      // Fall back to standard filename parameter below.
    }
  }

  const asciiMatch = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  if (asciiMatch?.[1]) {
    const base = asciiMatch[1].trim().split(/[/\\]/).pop()?.trim();
    if (base) return base;
  }

  return fallback;
}

export function formatReportError(
  error: unknown,
  fallback = "Không thể tải dữ liệu báo cáo. Vui lòng thử lại.",
): string {
  if (error instanceof ApiError) {
    if (error.status === 403 && !error.errorCode) {
      return "Bạn không có quyền truy cập báo cáo này.";
    }
    if (error.errorCode && error.errorCode in ERROR_CODE_MESSAGES) {
      return ERROR_CODE_MESSAGES[error.errorCode] || error.message;
    }
  }
  return getErrorMessage(error, fallback);
}

