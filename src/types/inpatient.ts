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

