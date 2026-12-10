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


