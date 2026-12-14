/**
 * ==============================================================================
 * Analytics, AI Insights, Export & System Audit Types
 * Aligned with Backend: com.hpms.entity.analytics
 * ==============================================================================
 */

import type { ISODateString, ISODateTimeString, PaginationMeta } from "./common";
import type { MedicalStaff, UserAccount } from "./auth";

/**
 * Audit log action classifications.
 */
export type AuditActionType =
  | "LOGIN"
  | "LOGOUT"
  | "VIEW"
  | "ADD"
  | "UPDATE"
  | "CANCEL"
  | "LOCK"
  | "AUTO_LOCK"
  | "DELETE"
  | "EXPORT"
  | "UNMASK"
  | "RESET_MFA"
  | "SYSTEM_WARNING";

/**
 * Audit outcome classification.
 */
export type AuditOutcome = "SUCCESS" | "FAILURE";

/**
 * Top disease breakdown item inside monthly metrics snapshot.
 */
export interface TopDiseaseMetric {
  icd10Code: string;
  diseaseNameVi: string;
  caseCount: number;
  percentage: number;
}

/**
 * Monthly operational aggregated metrics.
 * Matches backend `com.hpms.entity.analytics.MonthlyOperationalMetrics`.
 */
export interface MonthlyOperationalMetrics {
  metricId: string;
  reportMonth: string; // 'YYYY-MM'
  totalOutpatientVisits: number;
  emergencyVisitsCount: number;
  totalInpatientAdmissions: number;
  bedOccupancyRate: number; // Percentage (e.g. 85.50)
  avgLengthOfStayDays: number; // Days (e.g. 4.25)
  topDiseasesJson?: string;
  topDiseases?: TopDiseaseMetric[];
  totalPrescriptions: number;
  safetyOverrideCount: number;
  isClosed: boolean;
  closedAt?: ISODateTimeString | null;
  createdAt: ISODateTimeString;
}

/**
 * Monthly AI hospital operational insight report.
 * Matches backend `com.hpms.entity.analytics.MonthlyAiReport`.
 */
export interface MonthlyAiReport {
  reportId: string;
  reportMonth: string; // 'YYYY-MM'
  comparisonPeriod?: string | null;
  inputMetricsSnapshot?: Record<string, unknown> | string | null;
  aiInsightFull?: string | null;
  aiInsightSummary?: string | null;
  factCheckStatus?: string | null;
  triggerMode?: "MANUAL" | "SCHEDULED" | string | null;
  triggeredByAdminId?: string | null;
  triggeredByAdmin?: MedicalStaff | null;
  generatedAt: ISODateTimeString;
  emailDispatchedAt?: ISODateTimeString | null;
  zaloDispatchedAt?: ISODateTimeString | null;
}

/**
 * Historical report export log entry.
 * Matches backend `com.hpms.entity.analytics.ReportExportLog`.
 */
export interface ReportExportLog {
  reportExportId: string;
  reportCode: string;
  reportName: string;
  generatedByUserId?: string | null;
  generatedByUser?: MedicalStaff | null;
  generatedAt: ISODateTimeString;
  filterCriteriaJson?: string | null;
  outputFormat: "PDF" | "EXCEL" | "CSV" | string;
  fileName: string;
  rowCount: number;
  sha256Hash?: string | null;
  status: "COMPLETED" | "FAILED" | "PENDING" | string;
  durationMs: number;
}

/**
 * Append-only system audit log entry (PHI/HIPAA compliance).
 * Matches backend `com.hpms.entity.analytics.SystemAuditLog`.
 */
export interface SystemAuditLog {
  logId: string;
  actorId?: string | null;
  actor?: UserAccount | null;
  actionTimestamp: ISODateTimeString;
  actionType: AuditActionType;
  dataEntity: string;
  targetId?: string | null;
  outcome: AuditOutcome;
  changeDiff?: Record<string, unknown> | string | null;
  createdAt: ISODateTimeString;
}

/**
 * System audit log list item returned by `GET /api/v1/reports/audit-logs`.
 * Matches backend `com.hpms.dto.response.report.AuditLogItem`.
 */
export interface AuditLogItem {
  logId: string;
  timestamp: ISODateTimeString;
  actorUserId: string | null;
  actorUsername: string | null;
  actorStaffId: string | null;
  actionType: AuditActionType;
  dataEntity: string;
  targetId: string | null;
  outcome: AuditOutcome;
  hasDetail: boolean;
}

/**
 * System audit log detail returned by `GET /api/v1/reports/audit-logs/{logId}`.
 * Matches backend `com.hpms.dto.response.report.AuditLogDetail`.
 */
export interface AuditLogDetail {
  entry: AuditLogItem;
  changeDiff: unknown | null;
}

/**
 * Query parameters for searching audit logs.
 */
export interface AuditLogSearchQuery {
  from: ISODateString;
  to: ISODateString;
  actor?: string;
  actionType?: AuditActionType | "";
  dataEntity?: string;
  targetId?: string;
  outcome?: AuditOutcome | "";
  page?: number;
  size?: number;
}

/**
 * Paginated result from searching audit logs.
 */
export interface AuditLogSearchResult {
  items: AuditLogItem[];
  pagination: PaginationMeta;
  message?: string | null;
}

