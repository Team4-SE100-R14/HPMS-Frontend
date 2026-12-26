/**
 * ==============================================================================
 * Inpatient Management & Hospital Bed Operations Types
 * Aligned with Backend: com.hpms.entity.inpatient
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { Department, MedicalStaff } from "./auth";
import type { Icd10Diagnosis } from "./consultation";
import type { HealthRecord } from "./patient";

/**
 * Bed operational status.
 */
export type BedStatus =
  | "AVAILABLE"
  | "OCCUPIED"
  | "PENDING_DISINFECTION"
  | "MAINTENANCE";

/**
 * Inpatient hospitalization status.
 */
export type InpatientRecordStatus =
  | "INITIALIZED"
  | "UNDER_TREATMENT"
  | "DISCHARGED";

/**
 * Bed release reason for transfer or discharge.
 */
export type BedReleaseReason =
  | "DISCHARGE"
  | "DEPARTMENT_TRANSFER"
  | "BED_TRANSFER";

/**
 * Hospital physical bed master.
 * Matches backend `com.hpms.entity.inpatient.Bed`.
 */
export interface Bed {
  bedId: string;
  roomNumber: string;
  departmentCode: string;
  department?: Department | null;
  bedStatus: BedStatus;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Bed status transition audit history.
 * Matches backend `com.hpms.entity.inpatient.BedStatusHistory`.
 */
export interface BedStatusHistory {
  bedStatusHistoryId: string;
  bedId: string;
  bed?: Bed | null;
  oldStatus?: BedStatus | string | null;
  newStatus: BedStatus | string;
  changedAt: ISODateTimeString;
  changedByUserId?: string | null;
  changedByUser?: MedicalStaff | null;
  reason?: string | null;
}

/**
 * Inpatient hospitalization medical record.
 * Matches backend `com.hpms.entity.inpatient.InpatientRecord`.
 */
export interface InpatientRecord {
  inpatientId: string;
  recordId: string;
  healthRecord?: HealthRecord | null;
  admissionDateTime: ISODateTimeString;
  dischargeDateTime?: ISODateTimeString | null;
  admittingDepartmentCode: string;
  admittingDepartment?: Department | null;
  admissionDiagnosis: string;
  status: InpatientRecordStatus;
  attendingDoctorId: string;
  attendingDoctor?: MedicalStaff | null;
  currentBedId?: string | null;
  currentBed?: Bed | null;
  dischargeConclusion?: string | null;
  followUpInstructions?: string | null;
  lockedAt?: ISODateTimeString | null;
  icd10Code?: string | null;
  icd10Diagnosis?: Icd10Diagnosis | null;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Bed occupancy and patient transfer history.
 * Matches backend `com.hpms.entity.inpatient.BedUsageHistory`.
 */
export interface BedUsageHistory {
  historyId: string;
  inpatientId: string;
  inpatientRecord?: InpatientRecord | null;
  bedId: string;
  bed?: Bed | null;
  startTime: ISODateTimeString;
  endTime?: ISODateTimeString | null;
  releaseReason?: BedReleaseReason | null;
  createdAt: ISODateTimeString;
}

/**
 * Inpatient daily shift progress note.
 * Matches backend `com.hpms.entity.inpatient.InpatientProgressNote`.
 */
export interface InpatientProgressNote {
  noteId: string;
  inpatientId: string;
  inpatientRecord?: InpatientRecord | null;
  doctorId: string;
  doctor?: MedicalStaff | null;
  noteDateTime: ISODateTimeString;
  clinicalNarrative: string;
  careInstructions?: string | null;
  isLocked: boolean;
  createdAt: ISODateTimeString;
}

// ==============================================================================
// Inpatient Payloads & DTOs
// ==============================================================================

export interface AdmitInpatientPayload {
  recordId: string;
  admittingDepartmentCode: string;
  admissionDiagnosis: string;
  attendingDoctorId: string;
  bedId?: string;
  icd10Code?: string;
}

export interface TransferBedPayload {
  inpatientId: string;
  targetBedId: string;
  reason?: string;
}

export interface DischargeInpatientPayload {
  inpatientId: string;
  dischargeConclusion: string;
  followUpInstructions?: string;
}

export interface CreateProgressNotePayload {
  inpatientId: string;
  doctorId: string;
  clinicalNarrative: string;
  careInstructions?: string;
}

// ==============================================================================
// INCARE API Contracts (/api/v1/beds/**, /api/v1/inpatient-**, /encounters/{id}/admission)
// ==============================================================================

export type BedFilterStatus = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE";

export type BedCardStatus =
  | "EMPTY"
  | "AVAILABLE"
  | "MAINTENANCE"
  | "STABLE"
  | "NORMAL"
  | "WARNING"
  | "YELLOW"
  | "CRITICAL"
  | "RED"
  | "INCOMPLETE"
  | string;

export interface DoctorSummaryDto {
  staffId: string;
  fullName: string;
}

export interface DiagnosisSummaryDto {
  icd10Code: string;
  diseaseName: string;
}

export interface BedVitalReadingDto {
  parameter: string;
  value: string | null;
  level: string;
}

export interface BedCardResponse {
  bedId: string;
  bedLabel: string;
  bedStatus: BedStatus;
  cardStatus: BedCardStatus;
  inpatientId: string | null;
  patientCode: string | null;
  patientName: string | null;
  measuredAt: ISODateTimeString | null;
  readings: BedVitalReadingDto[];
}

export interface BedDetailResponse {
  bedId: string;
  bedLabel: string;
  bedStatus: BedStatus;
  cardStatus: BedCardStatus;
  roomNumber: string;
  departmentCode: string;
  departmentName: string;
  inpatientId: string | null;
  patientCode: string | null;
  patientName: string | null;
  attendingDoctor: DoctorSummaryDto | null;
  admissionDiagnosis: string | null;
  admittedAt: ISODateTimeString | null;
  daysInHospital: number | null;
  bedOccupiedSince: ISODateTimeString | null;
  measuredAt: ISODateTimeString | null;
  readings: BedVitalReadingDto[];
  citizenIdMasked?: string | null;
  phoneNumberMasked?: string | null;
  healthInsuranceNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhoneMasked?: string | null;
}

export interface BedFilterDepartmentResponse {
  departmentCode: string;
  departmentName: string;
  rooms: string[];
}

export interface BedFilterResponse {
  departments: BedFilterDepartmentResponse[];
}

export interface InpatientQueueItemResponse {
  inpatientId: string;
  patientId: string;
  patientFullName: string;
  departmentCode: string;
  departmentName: string;
  admissionDiagnosis: string;
  icd10Code: string | null;
  attendingDoctor: DoctorSummaryDto | null;
  indicatedAt: ISODateTimeString;
  waitingMinutes: number;
}

export interface ProgressNoteResponse {
  noteId: string;
  inpatientId: string;
  recordedAt: ISODateTimeString;
  doctor: DoctorSummaryDto | null;
  clinicalNarrative: string;
  assessment: string | null;
  examinationFindings: string | null;
  treatmentAdjustments: string | null;
}

export interface ReleasedBedSummary {
  bedId: string;
  bedStatus: BedStatus;
}

export interface DischargeResponse {
  inpatientId: string;
  status: string;
  admissionDateTime: ISODateTimeString;
  dischargeDateTime: ISODateTimeString;
  lockedAt: ISODateTimeString;
  releasedBed: ReleasedBedSummary | null;
  conclusion: string;
  dischargeCondition: string;
  followUpInstructions: string;
}

export interface InpatientDepartmentResponse {
  departmentCode: string;
  departmentName: string;
}

export interface SourceEncounterSummaryDto {
  encounterId: string;
  status: string;
  completedAt: ISODateTimeString | null;
  disposition?: string | null;
  treatmentConclusion?: string | null;
}

export interface AdmissionResponse {
  inpatientId: string;
  status: string;
  patientId: string;
  treatmentDepartmentCode: string;
  attendingDoctor: DoctorSummaryDto | null;
  admissionDiagnosis: string;
  icd10: DiagnosisSummaryDto | null;
  indicatedAt: ISODateTimeString;
  sourceEncounter: SourceEncounterSummaryDto | null;
}

export interface AllocateBedRequest {
  bedId: string;
}

export interface TransferBedRequest {
  sourceBedId?: string;
  targetBedId: string;
  reason: string;
}

export interface RecordProgressNoteRequest {
  clinicalNarrative: string;
  assessment?: string | null;
  examinationFindings?: string | null;
  treatmentAdjustments?: string | null;
}

export interface DischargeRequest {
  conclusion: string;
  dischargeCondition: string;
  followUpInstructions: string;
}

export interface AdmitPatientRequest {
  treatmentDepartmentCode: string;
  attendingDoctorId: string;
  admissionDiagnosis: string;
  icd10Code: string;
}

