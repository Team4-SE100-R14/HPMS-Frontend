/**
 * ==============================================================================
 * Patient Profile & Digital Health Record (Sổ sức khỏe) Types
 * Aligned with Backend: com.hpms.entity.patient
 * ==============================================================================
 */

import type { ISODateString, ISODateTimeString } from "./common";
import type { Gender, UserAccount } from "./auth";

/**
 * Health record booklet status.
 */
export type HealthRecordStatus = "ACTIVE" | "LOCKED";

export type BloodType = "A" | "B" | "AB" | "O";

export type RhFactor = "Rh+" | "Rh-";

/**
 * Past and ongoing disease status.
 */
export type MedicalConditionStatus = "ONGOING" | "PAST" | "TREATED";

/**
 * Drug allergy severity level according to clinical standards.
 */
export type AllergySeverity = "MILD" | "MODERATE" | "SEVERE" | "ANAPHYLAXIS";

/**
 * Patient master demographic profile.
 * Matches backend `com.hpms.entity.patient.Patient`.
 */
export interface Patient {
  patientId: string;
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender;
  citizenId?: string | null;
  phoneNumber: string;
  address: string;
  healthInsuranceNumber?: string | null;
  emergencyContactName: string;
  emergencyContactPhone: string;
  registrationDate: ISODateString;
  userId?: string | null;
  user?: UserAccount | null;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Longitudinal digital health record header.
 * Matches backend `com.hpms.entity.patient.HealthRecord`.
 */
export interface HealthRecord {
  recordId: string;
  patientId: string;
  patient?: Patient | null;
  createdDate: ISODateString;
  status: HealthRecordStatus;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
  medicalHistories?: MedicalHistory[];
  drugAllergies?: DrugAllergyHistory[];
}

/**
 * Patient chronic / treated medical disease history.
 * Matches backend `com.hpms.entity.patient.MedicalHistory`.
 */
export interface MedicalHistory {
  historyId: string;
  recordId: string;
  healthRecord?: HealthRecord | null;
  conditionName: string;
  diagnosisDate: ISODateString;
  description?: string | null;
  status: MedicalConditionStatus;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Patient drug allergen sensitivity history.
 * Matches backend `com.hpms.entity.patient.DrugAllergyHistory`.
 */
export interface DrugAllergyHistory {
  allergyId: string;
  patientId: string;
  patient?: Patient | null;
  activeIngredient: string;
  severity: AllergySeverity;
  clinicalManifestation?: string | null;
  recordedDate: ISODateString;
  allergyCode?: string | null;
  isActive: boolean;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

// ==============================================================================
// Patient Payloads & DTOs
// ==============================================================================

export interface CreatePatientPayload {
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender;
  citizenId?: string;
  phoneNumber: string;
  address: string;
  healthInsuranceNumber?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

export interface UpdatePatientPayload extends Partial<CreatePatientPayload> {}

export interface CreateMedicalHistoryPayload {
  recordId: string;
  conditionName: string;
  diagnosisDate: ISODateString;
  description?: string;
  status: MedicalConditionStatus;
}

export interface CreateDrugAllergyPayload {
  patientId: string;
  activeIngredient: string;
  severity: AllergySeverity;
  clinicalManifestation?: string;
  allergyCode?: string;
}

// ==============================================================================
// Patient Intake & PII Unmask API Contracts (UC-ADM-01, UC-ADM-02, UC-ADM-05)
// ==============================================================================

export type PiiAttribute =
  | "CITIZEN_ID"
  | "PHONE_NUMBER"
  | "EMERGENCY_CONTACT_PHONE";

export interface SearchPatientRequest {
  citizenId?: string | null;
  phoneNumber?: string | null;
  fullName?: string | null;
  dateOfBirth?: ISODateString | null;
}

export interface RegisterPatientRequest {
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender;
  phoneNumber: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  citizenId?: string | null;
  healthInsuranceNumber?: string | null;
  address?: string | null;
}

export interface PatientSummaryResponse {
  patientId: string;
  healthRecordId: string;
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender | string;
  citizenIdMasked: string | null;
  phoneNumberMasked: string | null;
  registrationDate: ISODateString;
}

export interface PatientDetailResponse {
  patientId: string;
  healthRecordId: string;
  fullName: string;
  dateOfBirth: ISODateString;
  gender: Gender | string;
  citizenIdMasked: string | null;
  phoneNumberMasked: string | null;
  emergencyContactName: string | null;
  emergencyContactPhoneMasked: string | null;
  registrationDate: ISODateString;
}

export interface PatientRegisteredResponse {
  patient: PatientSummaryResponse;
  phoneSharedWithOtherPatient: boolean;
}

export interface UnmaskRequest {
  attribute: PiiAttribute;
}

export interface UnmaskResponse {
  attribute: PiiAttribute;
  value: string;
  displaySeconds: number;
}

// ==============================================================================
// Patient Portal API Contracts (/api/v1/patient/**)
// ==============================================================================

export interface PatientPortalDiagnosis {
  icd10Code: string;
  diseaseName: string;
}

export interface PatientPortalAllergy {
  activeIngredient: string;
  severity: AllergySeverity | string;
  manifestation: string | null;
  recordedDate: ISODateString | null;
}

export type PatientPortalMedicalHistoryStatus =
  | "ONGOING"
  | "PAST"
  | "TREATED";

export interface PatientPortalMedicalHistoryItem {
  icd10Code: string | null;
  conditionName: string;
  diagnosisDate: ISODateString | null;
  status: PatientPortalMedicalHistoryStatus | string;
  chronicDisease: boolean;
}

export interface PatientPortalEmergencyContact {
  name: string | null;
  phoneMasked: string | null;
}

export interface PatientProfileResponse {
  patientCode: string;
  healthRecordId: string | null;
  fullName: string;
  dateOfBirth: ISODateString | null;
  gender: Gender | string | null;
  address: string | null;
  citizenIdMasked: string | null;
  phoneNumberMasked: string | null;
  emergencyContact: PatientPortalEmergencyContact | null;
  healthInsuranceNumber: string | null;
  registrationDate: ISODateString | null;
  allergies: PatientPortalAllergy[];
  medicalHistory: PatientPortalMedicalHistoryItem[];
  avatarUrl?: string | null;
  bloodType?: BloodType | string | null;
  rhFactor?: RhFactor | string | null;
}

export interface UpdateOwnProfileRequest {
  phoneNumber?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

export interface AvatarUploadInitResponse {
  objectKey: string;
  uploadUrl: string;
  contentType: string;
  maxSizeBytes: number;
}

export interface OwnUnmaskRequest {
  attributes: PiiAttribute[];
}

export interface OwnUnmaskResponse {
  values: Partial<Record<PiiAttribute, string | null>>;
}

export interface PatientPortalAttachment {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface PatientEncounterSummaryResponse {
  encounterId: string;
  examDate: ISODateString;
  status: string;
  doctorName: string | null;
  departmentName: string | null;
  diagnosis: PatientPortalDiagnosis | null;
}

export interface PatientEncounterDoctor {
  fullName: string | null;
  departmentName: string | null;
}

export interface PatientEncounterMedicine {
  medicationName: string;
  activeIngredient: string | null;
  strength: string | null;
  quantity: number | null;
  unit: string | null;
  usageFrequency: string | null;
  dosageInstructions: string | null;
  doctorInstructions?: string | null;
  administrationRoute: string | null;
  durationDays: number | null;
}

export interface PatientEncounterPrescription {
  prescriptionCode: string;
  prescribedAt: ISODateTimeString | null;
  medicines: PatientEncounterMedicine[];
}

export interface PatientEncounterParaclinicalResult {
  detailId: string;
  serviceName: string;
  serviceType: string;
  completedAt: ISODateTimeString | null;
  quantitativeResult: string | null;
  qualitativeConclusion: string | null;
  attachments: PatientPortalAttachment[];
}

export interface PatientEncounterDetailResponse {
  encounterId: string;
  examDate: ISODateString;
  completedAt: ISODateTimeString | null;
  status: string;
  doctor: PatientEncounterDoctor | null;
  diagnosis: PatientPortalDiagnosis | null;
  secondaryDiagnoses?: PatientPortalDiagnosis[];
  conclusion: string | null;
  doctorInstructions: string | null;
  prescriptions: PatientEncounterPrescription[];
  paraclinicalResults: PatientEncounterParaclinicalResult[];
}

export interface PatientInpatientSummaryResponse {
  inpatientId: string;
  departmentName: string | null;
  admittedAt: ISODateString | null;
  dischargedAt: ISODateString | null;
  status: string;
  admissionDiagnosis: string | null;
  diagnosis: PatientPortalDiagnosis | null;
  dischargeConclusion: string | null;
}

export interface PatientMedicationResponse {
  medicationName: string;
  activeIngredient: string | null;
  strength: string | null;
  usageFrequency: string | null;
  dosageInstructions: string | null;
  doctorInstructions?: string | null;
  administrationRoute: string | null;
  quantity: number | null;
  unit: string | null;
  durationDays: number | null;
  startDate: ISODateString | null;
  endDate: ISODateString | null;
  daysLeft: number;
  status: string;
  prescriptionCode: string;
  encounterId: string;
  doctorName: string | null;
}

export interface PatientParaclinicalResultSummaryResponse {
  detailId: string;
  orderId: string;
  serviceName: string;
  serviceType: string;
  completedAt: ISODateString | null;
  status: string;
  encounterId: string;
  attachmentCount: number;
}

export interface PatientParaclinicalResultDetailResponse {
  detailId: string;
  orderId: string;
  serviceName: string;
  serviceType: string;
  completedAt: ISODateTimeString | null;
  status: string;
  encounterId: string;
  orderedBy: string | null;
  quantitativeResult: string | null;
  qualitativeConclusion: string | null;
  attachments: PatientPortalAttachment[];
}


