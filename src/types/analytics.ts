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
  | "TRIGGER_AI_REPORT"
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

export type ReportCode =
  | "UC-REPORT-01A"
  | "UC-REPORT-01B"
  | "UC-REPORT-02"
  | "UC-REPORT-03"
  | "UC-REPORT-04"
  | "UC-REPORT-05";

export type OperationalReportCode =
  | "UC-REPORT-01A"
  | "UC-REPORT-01B"
  | "UC-REPORT-02"
  | "UC-REPORT-03"
  | "UC-REPORT-04";

export type VitalTrendParameter =
  | "RESPIRATORY_RATE"
  | "SPO2"
  | "PULSE_RATE"
  | "SYSTOLIC_BP"
  | "DIASTOLIC_BP"
  | "TEMPERATURE";

export type VitalTrendResolution = "MONTH" | "QUARTER" | "YEAR";

export interface VitalTrendQuery {
  patientId: string;
  parameters?: VitalTrendParameter[];
  resolution: VitalTrendResolution;
}

export interface VitalTrendReferenceRange {
  redLowMax: number | null;
  yellowLowMax: number | null;
  yellowHighMin: number | null;
  redHighMin: number | null;
}

export interface VitalTrendPoint {
  time: ISODateTimeString;
  value: number;
  alerted: boolean;
}

export interface VitalTrendBucket {
  period: string;
  count: number;
  average: number;
  min: number;
  max: number;
  alertedCount: number;
}

export interface VitalTrendSeries {
  parameter: VitalTrendParameter;
  referenceRange: VitalTrendReferenceRange | null;
  trendAvailable: boolean;
  message: string | null;
  pointsTruncated: boolean;
  points: VitalTrendPoint[];
  buckets: VitalTrendBucket[];
}

export interface VitalTrendReportResponse {
  patientId: string;
  resolution: VitalTrendResolution;
  generatedAt: ISODateTimeString;
  series: VitalTrendSeries[];
}

export type ReportFormat = "PDF" | "XLSX";
export type ReportAggregation = "MONTH" | "YEAR";
export type ReportAgeGroup =
  | "UNDER_18"
  | "AGE_18_39"
  | "AGE_40_59"
  | "AGE_60_PLUS";
export type ReportGender = "MALE" | "FEMALE" | "OTHER";
export type ReportDdiSeverity = "SEVERE" | "MODERATE" | "MILD";
export type EncounterOutcomeCode =
  | "OUTPATIENT_COMPLETED"
  | "INPATIENT_ADMISSION"
  | "TRANSFER_OUT"
  | "UNCLASSIFIED";

export interface PatientVolumeQuery {
  from: ISODateString;
  to: ISODateString;
  mode: ReportAggregation;
}

export interface PatientVolumeLabelCount {
  label: string;
  count: number;
}

export interface PatientVolumePeriodCount {
  period: string;
  uniquePatients: number;
  intakes: number;
}

export interface PatientVolumeReportResponse {
  from: ISODateString;
  to: ISODateString;
  mode: ReportAggregation;
  generatedAt: ISODateTimeString;
  empty: boolean;
  uniquePatients: number;
  outpatientVisits: number;
  inpatientAdmissions: number;
  ageGroups: PatientVolumeLabelCount[];
  genders: PatientVolumeLabelCount[];
  outcomes: PatientVolumeLabelCount[];
  periods: PatientVolumePeriodCount[];
}

export interface BedStatusCounts {
  available: number;
  occupied: number;
  pendingDisinfection: number;
  maintenance: number;
}

export interface DepartmentCapacity {
  departmentCode: string;
  departmentName: string;
  totalBeds: number;
  statusCounts: BedStatusCounts;
  occupancyRate: number | null;
}

export interface BedCapacityReportResponse {
  department: string;
  snapshotAt: ISODateTimeString;
  empty: boolean;
  totalBeds: number;
  statusCounts: BedStatusCounts | null;
  occupancyRate: number | null;
  averageStayDays: number | null;
  stayRecords: number;
  departments: DepartmentCapacity[];
}

export interface BedUsageItem {
  historyId: string;
  bedId: string;
  roomNumber: string;
  departmentCode: string;
  inpatientId: string;
  patientId: string;
  startTime: ISODateTimeString;
  endTime: ISODateTimeString | null;
  releaseReason: string | null;
}

export interface BedUsageHistoryQuery {
  department?: string;
  page?: number;
  size?: number;
}

export interface BedUsageHistoryResult {
  items: BedUsageItem[];
  pagination: PaginationMeta;
}

export interface IcdFrequencyQuery {
  from: ISODateString;
  to: ISODateString;
  gender?: ReportGender | "";
  ageGroup?: ReportAgeGroup | "";
  top?: 10 | 50;
}

export interface IcdFrequencyItem {
  rank: number;
  icd10Code: string;
  diseaseNameVi: string;
  caseCount: number;
  percentage: number;
}

export interface IcdFrequencyReportResponse {
  from: ISODateString;
  to: ISODateString;
  gender: string | null;
  ageGroup: ReportAgeGroup | null;
  top: number;
  generatedAt: ISODateTimeString;
  empty: boolean;
  validCases: number;
  unmappedCases: number;
  items: IcdFrequencyItem[];
}

export interface MedicationSafetyQuery {
  from: ISODateString;
  to: ISODateString;
  severity?: ReportDdiSeverity[];
  doctorId?: string;
  medication?: string;
  patientId?: string;
  parameters?: VitalTrendParameter[];
  resolution?: VitalTrendResolution;
}

export interface MedicationWarningCounts {
  severe: number;
  moderate: number;
  mild: number;
}

export interface MedicationOverrideCase {
  prescriptionCode: string;
  doctorId: string;
  doctorName: string;
  severity: ReportDdiSeverity | null;
  justification: string | null;
  prescribedAt: ISODateTimeString;
}

export interface MedicationInteractionPair {
  ingredientA: string;
  ingredientB: string;
  severity: ReportDdiSeverity;
  count: number;
}

export interface DoctorMedicationCompliance {
  doctorId: string;
  doctorName: string;
  lockedPrescriptions: number;
  checkedPrescriptions: number;
  missingCheckCount: number;
  overrideCount: number;
  overridesWithoutReason: number;
  complianceRate: number;
}

export interface MedicationMissingCheck {
  prescriptionCode: string;
  doctorId: string;
  doctorName: string;
  prescribedAt: ISODateTimeString;
}

export interface MedicationSafetyReportResponse {
  from: ISODateString;
  to: ISODateString;
  severities: ReportDdiSeverity[];
  doctorId: string | null;
  medication: string | null;
  generatedAt: ISODateTimeString;
  empty: boolean;
  lockedPrescriptions: number;
  checkedPrescriptions: number;
  missingCheckCount: number;
  unreadableChecks: number;
  warnings: MedicationWarningCounts;
  unverifiedInteractions: number;
  overrideCount: number;
  overridesWithoutReason: number;
  unresolvedSevere: number;
  overrides: MedicationOverrideCase[];
  topPairs: MedicationInteractionPair[];
  doctors: DoctorMedicationCompliance[];
  missingChecks: MedicationMissingCheck[];
}

export interface ExportReportRequest {
  format: ReportFormat;
  from?: ISODateString;
  to?: ISODateString;
  mode?: ReportAggregation;
  department?: string;
  gender?: ReportGender;
  ageGroup?: ReportAgeGroup;
  top?: 10 | 50;
  severity?: ReportDdiSeverity[];
  doctorId?: string;
  medication?: string;
  patientId?: string;
  parameters?: VitalTrendParameter[];
  resolution?: VitalTrendResolution;
}

export interface ExportedReportFile {
  blob: Blob;
  fileName: string;
  contentType: string;
  sha256: string | null;
}

/**
 * ==============================================================================
 * Monthly AI Executive Report (UC-REPORT-07)
 * Aligned with Backend: com.hpms.controller.analytics.*
 * ==============================================================================
 */

export type AiReportFactCheckStatus =
  | "PENDING"
  | "VERIFIED"
  | "FAILED"
  | "AI_UNAVAILABLE";

export type AiReportTriggerMode = "MANUAL" | "SCHEDULED";

export type AiReportChannel = "EMAIL" | "TELEGRAM";

export interface AiReportTriggerQuery {
  month?: string;
  monthsCount?: number;
  topDiseases?: number;
  compareMonth?: string;
  compareMonthsCount?: number;
}

export interface AiReportTriggerResponse {
  reportId: string;
  reportMonth: string;
  comparisonPeriod: string;
  generatedAt: ISODateTimeString;
  triggerMode: AiReportTriggerMode | string;
  factCheckStatus: AiReportFactCheckStatus | string;
  webhookDispatched: boolean;
  cooldownUntil: ISODateTimeString;
  message: string;
  disclaimer: string;
}

export interface AiReportDetailResponse {
  reportId: string;
  reportMonth: string;
  comparisonPeriod: string | null;
  factCheckStatus: AiReportFactCheckStatus | string;
  aiInsightSummary: string | null;
  aiInsightFull: string | null;
  reportS3Key: string | null;
  pipelineExecutionArn: string | null;
  generatedAt: ISODateTimeString;
  emailDispatchedAt: ISODateTimeString | null;
  zaloDispatchedAt: ISODateTimeString | null;
  downloadable: boolean;
}

export interface AiReportDownloadResponse {
  url: string;
  expiresInSeconds: number;
}

export interface AiReportRecipientResponse {
  recipientId: string;
  channel: AiReportChannel;
  destination: string;
  label: string | null;
  active: boolean;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

export interface AiReportRecipientRequest {
  channel: AiReportChannel;
  destination: string;
  label?: string | null;
  active?: boolean;
}

export interface MonthlyDispositionBreakdown {
  dischargedHomeWithPrescription: number;
  admittedToInpatient: number;
  transferredToAnotherHospital: number;
  unclassified: number;
}

export interface MonthlyTopDiseaseMetric {
  icd10Code: string;
  diseaseNameVi: string;
  caseCount: number;
  percentage: number;
  changePercent: number | null;
}

export interface MonthlyMetricsResponse {
  reportMonth: string;
  totalOutpatientVisits: number;
  emergencyVisits: number;
  nonEmergencyVisits: number;
  dispositions: MonthlyDispositionBreakdown;
  totalInpatientAdmissions: number;
  totalInpatientDischarges: number;
  bedOccupancyRate: number | null;
  averageLengthOfStayDays: number | null;
  bedMaintenanceEvents: number;
  topDiseases: MonthlyTopDiseaseMetric[];
  totalLockedPrescriptions: number;
  safetyOverrideCount: number;
}

export interface MonthlyMetricsReportResponse {
  evaluationMonth: string;
  comparisonPeriod: string;
  generatedAt: ISODateTimeString;
  months: MonthlyMetricsResponse[];
}

export interface ParsedAiInsightFull {
  executiveSummary: string | null;
  highlights: string[];
  alerts: string[];
  rawText: string | null;
}

