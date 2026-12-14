/**
 * ==============================================================================
 * Outpatient Clinical Consultation & Diagnostic Encounter Types
 * Aligned with Backend: com.hpms.entity.consultation
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { MedicalStaff } from "./auth";
import type { HealthRecord, Patient } from "./patient";

/**
 * Encounter workflow status.
 */
export type EncounterStatus =
  | "WAITING"
  | "IN_PROGRESS"
  | "AWAITING_LAB"
  | "COMPLETED";

/**
 * Triage acuity categorization.
 */
export type AcuityCategory = "EMERGENCY" | "NON_EMERGENCY";

/**
 * ICD-10 diagnostic disease catalog item.
 * Matches backend `com.hpms.entity.consultation.Icd10Diagnosis`.
 */
export interface Icd10Diagnosis {
  icd10Code: string;
  diseaseNameVi: string;
  diseaseNameEn?: string | null;
  specialtyGroup?: string | null;
  isChronicDisease: boolean;
  isActive: boolean;
}

/**
 * Outpatient clinical examination encounter record.
 * Matches backend `com.hpms.entity.consultation.ClinicalEncounter`.
 */
export interface ClinicalEncounter {
  encounterId: string;
  patientId: string;
  patient?: Patient | null;
  recordId: string;
  healthRecord?: HealthRecord | null;
  doctorId: string;
  doctor?: MedicalStaff | null;
  examDateTime: ISODateTimeString;
  chiefComplaint: string;
  clinicalSymptoms?: string | null;
  preliminaryDiagnosis?: Icd10Diagnosis | null;
  preliminaryIcd10Code?: string | null;
  finalDiagnosis?: Icd10Diagnosis | null;
  finalIcd10Code?: string | null;
  treatmentConclusion?: string | null;
  acuityCategory?: AcuityCategory | null;
  priorityLevel?: number | null; // 1 (highest) to 5 (lowest)
  queueNumber?: number | null;
  status: EncounterStatus;
  isLocked: boolean;
  closureNote?: string | null;
  completionTime?: ISODateTimeString | null;
  lockedAt?: ISODateTimeString | null;
  lockedBy?: MedicalStaff | null;
  createdAt: ISODateTimeString;
}

/**
 * Post-lock addendum for an encounter after sealing/locking.
 * Matches backend `com.hpms.entity.consultation.ClinicalAddendum`.
 */
export interface ClinicalAddendum {
  addendumId: string;
  encounterId: string;
  encounter?: ClinicalEncounter | null;
  addendumContent: string;
  reasonForAddendum: string;
  createdByDoctorId: string;
  createdByDoctor?: MedicalStaff | null;
  createdAt: ISODateTimeString;
  isLocked: boolean;
}

// ==============================================================================
// Consultation Payloads & DTOs
// ==============================================================================

export interface CreateEncounterPayload {
  patientId: string;
  recordId: string;
  doctorId: string;
  chiefComplaint: string;
  clinicalSymptoms?: string;
  acuityCategory?: AcuityCategory;
  priorityLevel?: number;
  queueNumber?: number;
}

export interface UpdateEncounterPayload {
  clinicalSymptoms?: string;
  preliminaryIcd10Code?: string;
  finalIcd10Code?: string;
  treatmentConclusion?: string;
  status?: EncounterStatus;
}

export interface CloseEncounterPayload {
  finalIcd10Code: string;
  treatmentConclusion: string;
  closureNote?: string;
}

export interface CreateAddendumPayload {
  encounterId: string;
  addendumContent: string;
  reasonForAddendum: string;
}

// Re-export clinical workflow types for use across examination UI
export type {
  ClinicalPatient,
  ClinicalOrder,
  ClinicalOrderStatus,
  ClinicalSubService,
  EncounterSnapshot,
} from "@/utils/clinicalWorkflow";

// ==============================================================================
// Reception & Outpatient Queue API Contracts (UC-ADM-03)
// ==============================================================================

export interface CreateEncounterRequest {
  patientId: string;
  chiefComplaint: string;
  acuityCategory: AcuityCategory;
}

export interface EncounterQueuedResponse {
  encounterId: string;
  patientId: string;
  departmentCode: string;
  departmentName: string;
  acuityCategory: AcuityCategory;
  priorityLevel: number;
  queueNumber: number;
  status: EncounterStatus | string;
  createdAt: ISODateTimeString;
  notifyFailed: boolean;
}

export interface QueueItemResponse {
  encounterId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  chiefComplaint: string;
  priorityLevel: number;
  queueNumber: number;
  queueDate: string;
  departmentCode: string;
  status: EncounterStatus | string;
  createdAt: ISODateTimeString;
}

export interface CalledEncounterResponse {
  encounterId: string;
  status: EncounterStatus | string;
  patientId: string;
  departmentCode: string;
  queueNumber: number;
  doctor: {
    staffId: string;
    fullName: string;
  };
  startedAt: ISODateTimeString;
  notifyFailed: boolean;
}

export interface EncounterCalledEvent {
  encounterId: string;
  departmentCode: string;
  queueNumber: number;
  doctorName: string;
  calledAt: ISODateTimeString;
}


