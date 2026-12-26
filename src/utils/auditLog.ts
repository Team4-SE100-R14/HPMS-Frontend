import { ApiError, ERROR_CODE_MESSAGES, getErrorMessage } from "@/services/apiError";
import type { AuditActionType, AuditLogItem } from "@/types/analytics";

export const HOSPITAL_TIME_ZONE = "Asia/Ho_Chi_Minh";

export type AuditActionTone = "critical" | "warning" | "info" | "brand" | "neutral";

export interface AuditActionMeta {
  label: string;
  tone: AuditActionTone;
  sensitive: boolean;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Current calendar date (`YYYY-MM-DD`) in the hospital's time zone (`Asia/Ho_Chi_Minh`).
 */
export function getHospitalTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: HOSPITAL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Shift a `YYYY-MM-DD` date string by `deltaDays` using pure UTC calendar math.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  if (!ISO_DATE_RE.test(isoDate)) {
    return isoDate;
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Default inclusive date range ending on hospital today (7 days by default).
 */
export function getDefaultAuditDateRange(
  days = 7,
  now: Date = new Date(),
): { from: string; to: string } {
  const safeDays = Math.max(1, Math.floor(days));
  const to = getHospitalTodayIso(now);
  const from = shiftIsoDate(to, -(safeDays - 1));
  return { from, to };
}

/**
 * Validate audit log search period matching Backend `ReportPeriod`: `from <= to <= today`.
 */
export function validateAuditDateRange(
  from: string,
  to: string,
  today: string = getHospitalTodayIso(),
): string | null {
  const f = from.trim();
  const t = to.trim();
  if (!f || !t || !ISO_DATE_RE.test(f) || !ISO_DATE_RE.test(t)) {
    return "Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc hợp lệ.";
  }
  if (f > t) {
    return ERROR_CODE_MESSAGES.RPT_001;
  }
  if (t > today) {
    return ERROR_CODE_MESSAGES.RPT_002;
  }
  return null;
}

/**
 * Format an ISO instant string as `DD/MM/YYYY HH:mm:ss` in `Asia/Ho_Chi_Minh`.
 */
export function formatAuditTimestamp(iso: string): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HOSPITAL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(parsed);

  const byType = new Map(parts.map((part) => [part.type, part.value]));
  const day = byType.get("day") ?? "00";
  const month = byType.get("month") ?? "00";
  const year = byType.get("year") ?? "0000";
  const hour = byType.get("hour") ?? "00";
  const minute = byType.get("minute") ?? "00";
  const second = byType.get("second") ?? "00";
  return `${day}/${month}/${year} ${hour}:${minute}:${second}`;
}

export const AUDIT_ACTION_META: Readonly<Record<AuditActionType, AuditActionMeta>> = {
  UNMASK: { label: "Giải mã / Xem PII", tone: "critical", sensitive: true },
  RESET_MFA: { label: "Đặt lại MFA", tone: "critical", sensitive: true },
  LOCK: { label: "Khóa tài khoản", tone: "warning", sensitive: true },
  AUTO_LOCK: { label: "Tự động khóa", tone: "warning", sensitive: true },
  DELETE: { label: "Xóa dữ liệu", tone: "critical", sensitive: true },
  SYSTEM_WARNING: { label: "Cảnh báo hệ thống", tone: "warning", sensitive: true },
  CANCEL: { label: "Hủy bản ghi", tone: "warning", sensitive: false },
  ADD: { label: "Tạo mới", tone: "brand", sensitive: false },
  UPDATE: { label: "Cập nhật", tone: "brand", sensitive: false },
  VIEW: { label: "Xem dữ liệu", tone: "info", sensitive: false },
  EXPORT: { label: "Xuất báo cáo", tone: "info", sensitive: false },
  TRIGGER_AI_REPORT: { label: "Kích hoạt báo cáo AI", tone: "brand", sensitive: false },
  LOGIN: { label: "Đăng nhập", tone: "neutral", sensitive: false },
  LOGOUT: { label: "Đăng xuất", tone: "neutral", sensitive: false },
};

export const AUDIT_ACTION_OPTIONS: ReadonlyArray<{
  value: AuditActionType;
  label: string;
}> = (Object.keys(AUDIT_ACTION_META) as AuditActionType[]).map((value) => ({
  value,
  label: AUDIT_ACTION_META[value].label,
}));

export function getAuditActionMeta(actionType: string): AuditActionMeta {
  if (Object.prototype.hasOwnProperty.call(AUDIT_ACTION_META, actionType)) {
    return AUDIT_ACTION_META[actionType as AuditActionType];
  }
  return {
    label: actionType || "Không xác định",
    tone: "neutral",
    sensitive: false,
  };
}

/**
 * Entity options aligned with Backend `AuditConstants` and `ReportConstants`,
 * grouped by clinical/admin module for clear filtering in the Audit Log UI.
 */
export const AUDIT_ENTITY_GROUPS: ReadonlyArray<{
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}> = [
  {
    label: "Tài khoản, Khoa & Bệnh nhân",
    options: [
      { value: "staff_account", label: "Tài khoản nhân viên" },
      { value: "patient_account", label: "Tài khoản bệnh nhân" },
      { value: "department", label: "Khoa / Phòng" },
      { value: "patient", label: "Hồ sơ bệnh nhân" },
      { value: "patient.search", label: "Tra cứu bệnh nhân" },
      { value: "patient.portal", label: "Cổng bệnh nhân" },
      { value: "health_record", label: "Sổ sức khỏe" },
      { value: "drug_allergy_history", label: "Tiền sử dị ứng thuốc" },
      { value: "medical_history", label: "Tiền sử bệnh lý" },
    ],
  },
  {
    label: "Khám bệnh & Nội trú",
    options: [
      { value: "clinical_encounter", label: "Lượt khám lâm sàng" },
      { value: "clinical_encounter.queue", label: "Hàng đợi khám" },
      { value: "clinical_encounter.mine", label: "Lượt khám của bác sĩ" },
      { value: "clinical_addendum", label: "Phụ lục lâm sàng" },
      { value: "hospital_transfer", label: "Chuyển viện" },
      { value: "inpatient_record", label: "Hồ sơ nội trú" },
      { value: "inpatient_record.queue", label: "Hàng đợi nội trú" },
      { value: "inpatient_progress_note", label: "Diễn tiến nội trú" },
      { value: "bed", label: "Giường bệnh" },
      { value: "bed_usage_history", label: "Lịch sử sử dụng giường" },
    ],
  },
  {
    label: "Đơn thuốc, Sinh hiệu & Cận lâm sàng",
    options: [
      { value: "prescription", label: "Đơn thuốc" },
      { value: "medication_safety_check", label: "Kiểm tra an toàn thuốc" },
      { value: "vital_signs_record", label: "Dấu hiệu sinh tồn" },
      { value: "vital_signs_evaluation", label: "Đánh giá sinh hiệu" },
      { value: "medical_alert", label: "Cảnh báo y tế" },
      { value: "paraclinical_order", label: "Phiếu chỉ định CLS" },
      { value: "paraclinical_order_detail", label: "Chi tiết chỉ định CLS" },
      { value: "media_attachment", label: "Tệp đính kèm CLS" },
    ],
  },
  {
    label: "Báo cáo & Phân tích",
    options: [
      { value: "report.export", label: "Xuất báo cáo" },
      { value: "report.ai", label: "Báo cáo AI điều hành" },
      { value: "report.icd_frequency", label: "Báo cáo tần suất ICD-10" },
      { value: "report.vital_trends", label: "Báo cáo diễn tiến sinh hiệu" },
    ],
  },
  {
    label: "Xác thực & Phiên làm việc",
    options: [
      { value: "auth.password", label: "Mật khẩu" },
      { value: "auth.password.change", label: "Đổi mật khẩu" },
      { value: "auth.mfa.enrollment", label: "Đăng ký MFA" },
      { value: "auth.mfa.totp", label: "Xác thực TOTP" },
      { value: "auth.mfa.recovery", label: "Khôi phục MFA" },
      { value: "auth.mfa.recovery-codes", label: "Mã khôi phục MFA" },
      { value: "auth.refresh.reuse", label: "Tái sử dụng refresh token" },
      { value: "auth.workstation.lock", label: "Khóa máy trạm tạm thời" },
      { value: "auth.workstation.unlock", label: "Mở khóa máy trạm" },
      { value: "auth.logout", label: "Đăng xuất" },
      { value: "auth.logout.all", label: "Đăng xuất tất cả thiết bị" },
    ],
  },
];

export const AUDIT_ENTITY_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = AUDIT_ENTITY_GROUPS.flatMap((group) => group.options);

const AUDIT_ENTITY_LABELS = new Map(
  AUDIT_ENTITY_OPTIONS.map((item) => [item.value, item.label]),
);

export function getAuditEntityLabel(entity: string): string {
  return AUDIT_ENTITY_LABELS.get(entity) ?? entity;
}

export function formatAuditActor(
  item: Pick<AuditLogItem, "actorUsername" | "actorStaffId" | "actorUserId">,
): { primary: string; secondary: string | null } {
  const username = item.actorUsername?.trim() || null;
  const staffId = item.actorStaffId?.trim() || null;
  const userId = item.actorUserId?.trim() || null;

  if (username) {
    return {
      primary: username,
      secondary: staffId ?? userId,
    };
  }
  if (staffId || userId) {
    return {
      primary: staffId ?? userId ?? "",
      secondary: staffId && userId ? userId : null,
    };
  }
  return {
    primary: "Hệ thống / Chưa xác định",
    secondary: null,
  };
}

export interface AuditDiffFieldRow {
  field: string;
  before: unknown;
  after: unknown;
}

export type StructuredAuditDiff =
  | { kind: "empty" }
  | {
      kind: "beforeAfter";
      before: unknown;
      after: unknown;
      extra?: Record<string, unknown>;
    }
  | {
      kind: "fieldPairs";
      rows: AuditDiffFieldRow[];
      raw: Record<string, unknown>;
    }
  | { kind: "json"; value: unknown };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractSiblingKeys(
  obj: Record<string, unknown>,
  omit: readonly string[],
): Record<string, unknown> | undefined {
  const entries = Object.entries(obj).filter(([key]) => !omit.includes(key));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function collectFromToPairs(
  obj: Record<string, unknown>,
  prefix: string,
  out: AuditDiffFieldRow[],
): void {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      if (
        Object.prototype.hasOwnProperty.call(value, "from") &&
        Object.prototype.hasOwnProperty.call(value, "to")
      ) {
        out.push({ field: path, before: value.from, after: value.to });
      } else {
        collectFromToPairs(value, path, out);
      }
    }
  }
}

/**
 * Normalize backend `changeDiff` JSON into an unambiguous display representation.
 */
export function extractStructuredDiff(changeDiff: unknown): StructuredAuditDiff {
  if (changeDiff === null || changeDiff === undefined) {
    return { kind: "empty" };
  }

  if (isPlainObject(changeDiff)) {
    if (
      Object.prototype.hasOwnProperty.call(changeDiff, "before") &&
      Object.prototype.hasOwnProperty.call(changeDiff, "after")
    ) {
      const extra = extractSiblingKeys(changeDiff, ["before", "after"]);
      return {
        kind: "beforeAfter",
        before: changeDiff.before,
        after: changeDiff.after,
        ...(extra ? { extra } : {}),
      };
    }
    if (
      Object.prototype.hasOwnProperty.call(changeDiff, "old") &&
      Object.prototype.hasOwnProperty.call(changeDiff, "new")
    ) {
      const extra = extractSiblingKeys(changeDiff, ["old", "new"]);
      return {
        kind: "beforeAfter",
        before: changeDiff.old,
        after: changeDiff.new,
        ...(extra ? { extra } : {}),
      };
    }

    const pairs: AuditDiffFieldRow[] = [];
    collectFromToPairs(changeDiff, "", pairs);
    if (pairs.length > 0) {
      return { kind: "fieldPairs", rows: pairs, raw: changeDiff };
    }
  }

  return { kind: "json", value: changeDiff };
}

export function formatDiffScalar(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

/**
 * Translate API errors into Vietnamese clinical admin UI messages.
 */
export function formatAuditError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return "Bạn không có quyền truy cập nhật ký hệ thống (chỉ dành cho Quản trị viên).";
    }
    if (error.errorCode === "RPT_001" || error.errorCode === "RPT_002") {
      return ERROR_CODE_MESSAGES[error.errorCode];
    }
  }
  return getErrorMessage(
    error,
    "Không thể tải nhật ký hệ thống. Vui lòng thử lại.",
  );
}

