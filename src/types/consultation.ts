/**
 * ==============================================================================
 * Outpatient Clinical Consultation & Diagnostic Encounter Types
 * Aligned with Backend: com.hpms.entity.consultation
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { MedicalStaff } from "./auth";
import type { BloodType, HealthRecord, Patient, RhFactor } from "./patient";

/**
 * Encounter workflow status.
 */
export type EncounterStatus =
  | "WAITING"
  | "IN_PROGRESS"
  | "AWAITING_LAB"
  | "COMPLETED"
  | "AUTO_LOCKED";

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

// ==============================================================================
// Doctor Clinical Examination API Contracts (UC-EXAM-01..04)
// ==============================================================================

export type EncounterDisposition =
  | "OUTPATIENT_COMPLETED"
  | "INPATIENT_ADMISSION"
  | "TRANSFER_OUT";

export interface MyEncounterPatient {
  patientId: string;
  fullName: string;
  age: number;
  gender: string;
}

export interface EncounterAutoLockedEvent {
  encounterId: string;
  departmentCode: string | null;
  queueNumber: number | null;
  previousStatus: string;
  lockedAt: ISODateTimeString;
}

export interface MyEncounterResponse {
  encounterId: string;
  status: EncounterStatus | string;
  patient: MyEncounterPatient;
  chiefComplaint: string;
  queueNumber: number | null;
  departmentCode: string | null;
  startedAt: ISODateTimeString | null;
  issuedTransferId: string | null;
}

export interface ExaminationDiagnosis {
  icd10Code: string;
  diseaseName: string;
}

export interface ExaminationPatient extends MyEncounterPatient {
  citizenIdMasked?: string | null;
  phoneNumberMasked?: string | null;
  healthInsuranceNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhoneMasked?: string | null;
}

export interface ExaminationResponse {
  encounterId: string;
  status: EncounterStatus | string;
  editable: boolean;
  patient: ExaminationPatient | null;
  queueNumber: number | null;
  departmentCode: string | null;
  startedAt: ISODateTimeString | null;
  chiefComplaint: string | null;
  clinicalSymptoms: string | null;
  preliminaryDiagnosis: ExaminationDiagnosis | null;
  finalDiagnosis: ExaminationDiagnosis | null;
  secondaryPreliminaryDiagnoses?: ExaminationDiagnosis[];
  secondaryFinalDiagnoses?: ExaminationDiagnosis[];
  savedAt?: ISODateTimeString | null;
}

export interface SaveExaminationRequest {
  chiefComplaint?: string;
  clinicalSymptoms?: string;
  preliminaryIcd10Code?: string;
  finalIcd10Code?: string;
  secondaryPreliminaryIcd10Codes?: string[];
  secondaryFinalIcd10Codes?: string[];
}

export type ExaminationAllergySeverity =
  | "MILD"
  | "MODERATE"
  | "SEVERE"
  | "ANAPHYLAXIS";

export interface ExaminationAllergy {
  allergyId: string;
  activeIngredient: string;
  severity: ExaminationAllergySeverity | string;
  manifestation: string | null;
  recordedDate: string | null;
}

export type ExaminationMedicalHistoryStatus = "ONGOING" | "PAST" | "TREATED";

export interface ExaminationMedicalHistoryItem {
  historyId: string;
  icd10Code: string | null;
  conditionName: string;
  diagnosisDate: string | null;
  description: string | null;
  status: ExaminationMedicalHistoryStatus | string;
  chronicDisease: boolean;
}

export interface ExaminationHealthRecordResponse {
  encounterId: string;
  patientId: string;
  healthRecordId: string;
  healthRecordStatus?: "ACTIVE" | "LOCKED" | string | null;
  healthRecordLockReason?: string | null;
  bloodType?: BloodType | string | null;
  rhFactor?: RhFactor | string | null;
  allergies: ExaminationAllergy[];
  medicalHistory: ExaminationMedicalHistoryItem[];
}

export interface UpdateBloodProfileRequest {
  bloodType: BloodType | null;
  rhFactor: RhFactor | null;
}

export interface BloodProfileResponse {
  healthRecordId: string;
  bloodType: BloodType | string | null;
  rhFactor: RhFactor | string | null;
}

export interface RecordAllergyRequest {
  activeIngredient: string;
  severity: ExaminationAllergySeverity;
  clinicalManifestation?: string | null;
  recordedDate?: string | null;
}

export interface RecordedAllergyResponse {
  allergyId: string;
  activeIngredient: string;
  severity: ExaminationAllergySeverity | string;
  manifestation: string | null;
  recordedDate: string | null;
  matchesFormulary: boolean;
}

export interface DeactivateAllergyRequest {
  reason: string;
}

export interface DeactivatedAllergyResponse {
  allergyId: string;
  activeIngredient: string;
  deactivatedAt: ISODateTimeString;
}

export interface RecordMedicalHistoryRequest {
  icd10Code?: string | null;
  conditionName?: string | null;
  diagnosisDate: string;
  description?: string | null;
  status: ExaminationMedicalHistoryStatus;
}

export interface UpdateMedicalHistoryRequest {
  status?: ExaminationMedicalHistoryStatus;
  description?: string;
}

export interface Icd10SuggestionResponse {
  icd10Code: string;
  diseaseNameVi: string;
  diseaseNameEn: string | null;
  specialtyGroup: string | null;
}

export interface SignOffRequest {
  treatmentConclusion: string;
  disposition?: EncounterDisposition | null;
  expectedFinalIcd10Code?: string;
}

export interface SignedEncounterResponse {
  encounterId: string;
  status: EncounterStatus | string;
  locked: boolean;
  treatmentConclusion: string;
  completedAt: ISODateTimeString;
  signedByStaffId: string;
}

export interface AddendumRequest {
  content: string;
  reason: string;
}

export interface AddendumResponse {
  addendumId: string;
  encounterId: string;
  content: string;
  reason: string;
  createdAt: ISODateTimeString;
  createdByStaffId: string;
  createdByName: string;
  locked: boolean;
}

export interface AddendumSubmitResult {
  addendum: AddendumResponse;
  replayed: boolean;
}


