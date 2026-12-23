/**
 * ==============================================================================
 * Pharmacy, Electronic Prescriptions & Medication Safety Types
 * Aligned with Backend: com.hpms.entity.prescription
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { MedicalStaff } from "./auth";
import type { ClinicalEncounter } from "./consultation";

/**
 * Electronic prescription lifecycle status.
 */
export type PrescriptionStatus = "DRAFT" | "LOCKED" | "CANCELLED";

/**
 * Clinical safety evaluation engine decision.
 */
export type SafetyDecision = "ALLOW" | "WARNING" | "BLOCK";

/**
 * Drug-drug interaction (DDI) severity levels.
 */
export type DrugInteractionSeverity =
  | "SEVERE"
  | "MODERATE"
  | "MILD"
  | "NghiemTrong"
  | "TrungBinh"
  | "Nhe";

/**
 * Hospital formulary medication master.
 * Matches backend `com.hpms.entity.prescription.Medication`.
 */
export interface Medication {
  medicationId: string;
  commercialName: string;
  activeIngredient: string;
  dosageStrength: string;
  unitOfMeasure: string;
  administrationRoute: string;
  medicationCode?: string | null;
  dosageForm?: string | null;
  isActive: boolean;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Prescription line item detail.
 * Matches backend `com.hpms.entity.prescription.PrescriptionDetail`.
 */
export interface PrescriptionDetail {
  detailId: string;
  prescriptionId: string;
  medicationId: string;
  medication?: Medication | null;
  quantity: number;
  dosageInstructions?: string | null;
  administrationRoute?: string | null;
  usageFrequency?: string | null;
  durationDays: number;
}

/**
 * Electronic prescription header.
 * Matches backend `com.hpms.entity.prescription.Prescription`.
 */
export interface Prescription {
  prescriptionId: string;
  encounterId: string;
  encounter?: ClinicalEncounter | null;
  doctorId: string;
  doctor?: MedicalStaff | null;
  prescribedDateTime: ISODateTimeString;
  doctorInstructions?: string | null;
  status: PrescriptionStatus;
  parentPrescriptionId?: string | null;
  parentPrescription?: Prescription | null;
  replacementReason?: string | null;
  prescriptionCode?: string | null;
  items?: PrescriptionDetail[];
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Drug-drug interaction matrix entry.
 * Matches backend `com.hpms.entity.prescription.DrugInteraction`.
 */
export interface DrugInteraction {
  interactionId: string;
  ingredientA: string;
  ingredientB: string;
  severity: DrugInteractionSeverity;
  description?: string | null;
}

/**
 * Structured warning item inside safety check evaluations.
 */
export interface SafetyWarningItem {
  type: "ALLERGY" | "DDI" | "CONTRAINDICATION" | string;
  severity: string;
  message: string;
  ingredientA?: string;
  ingredientB?: string;
  details?: string;
}

/**
 * Medication allergy and interaction safety check snapshot.
 * Matches backend `com.hpms.entity.prescription.MedicationSafetyCheck`.
 */
export interface MedicationSafetyCheck {
  checkId: string;
  prescriptionId: string;
  prescription?: Prescription | null;
  doctorId: string;
  doctor?: MedicalStaff | null;
  evaluationDateTime: ISODateTimeString;
  allergyCheckResult?: string | null;
  allergySeverity?: string | null;
  ddiCheckResult?: string | null;
  ddiSeverity?: string | null;
  warningListJson?: string;
  warnings?: SafetyWarningItem[];
  systemDecision: SafetyDecision;
  clinicalJustification?: string | null;
  interactionSource?: string;
  createdAt: ISODateTimeString;
}

// ==============================================================================
// Prescription Payloads & DTOs
// ==============================================================================

export interface PrescriptionItemPayload {
  medicationId: string;
  quantity: number;
  dosageInstructions?: string;
  administrationRoute?: string;
  usageFrequency?: string;
  durationDays: number;
}

export interface CreatePrescriptionPayload {
  encounterId: string;
  doctorId: string;
  doctorInstructions?: string;
  items: PrescriptionItemPayload[];
}

export interface EvaluateSafetyCheckPayload {
  encounterId: string;
  items: Array<{ medicationId: string }>;
}

export interface SafetyCheckOverridePayload {
  prescriptionId: string;
  clinicalJustification: string;
}

// ==============================================================================
// Backend UC-PRES-04.1..04.7 API Contracts
// ==============================================================================

/**
 * Formulary medication suggestion (`GET /v1/medications/search`).
 * Matches backend `MedicationSuggestionResponse`.
 */
export interface MedicationSuggestionResponse {
  medicationId: string;
  medicationCode: string | null;
  commercialName: string;
  activeIngredient: string;
  dosageForm: string | null;
  dosageStrength: string;
  unitOfMeasure: string;
  administrationRoute: string;
}

/**
 * One prescription line sent to `POST /encounters/{encounterId}/prescriptions`
 * or `PUT /prescriptions/{prescriptionId}`.
 * Matches backend `PrescriptionLineRequest`.
 */
export interface PrescriptionLineRequest {
  detailId?: string | null;
  medicationId: string;
  quantity: number;
  dosageInstructions: string;
  administrationRoute: string;
  usageFrequency: string;
  durationDays: number;
}

/**
 * Request body for creating or updating a prescription draft.
 * Matches backend `SavePrescriptionRequest`.
 */
export interface SavePrescriptionRequest {
  doctorInstructions: string | null;
  lines: PrescriptionLineRequest[];
}

/**
 * Request body for `POST /prescriptions/{prescriptionId}/safety-check`.
 * Matches backend `SafetyCheckRequest`.
 */
export interface SafetyCheckRequest {
  clinicalJustification?: string | null;
}

/**
 * Request body for `POST /prescriptions/{prescriptionId}/lock`.
 * Matches backend `LockPrescriptionRequest`.
 */
export interface LockPrescriptionRequest {
  clinicalJustification?: string | null;
}

/**
 * Request body for `POST /prescriptions/{prescriptionId}/replace`.
 * Matches backend `ReplacePrescriptionRequest`.
 */
export interface ReplacePrescriptionRequest {
  replacementReason: string;
}

export interface PrescriptionDoctorSummary {
  staffId: string;
  fullName: string;
}

export interface PrescriptionMedicationSummary {
  medicationId: string;
  medicationCode: string | null;
  commercialName: string;
  activeIngredient: string;
  dosageStrength: string;
  unitOfMeasure: string;
  dosageForm: string | null;
}

export interface PrescriptionLineResponse {
  detailId: string;
  medication: PrescriptionMedicationSummary | null;
  quantity: number;
  dosageInstructions: string;
  administrationRoute: string;
  usageFrequency: string;
  durationDays: number;
}

/**
 * Prescription DTO returned by workspace, create, save, cancel, lock, and replace endpoints.
 * Matches backend `PrescriptionResponse`.
 */
export interface PrescriptionResponse {
  prescriptionId: string;
  prescriptionCode: string;
  status: PrescriptionStatus;
  prescribedAt: ISODateTimeString;
  doctor: PrescriptionDoctorSummary | null;
  doctorInstructions: string | null;
  replacesPrescriptionId: string | null;
  replacementReason: string | null;
  lines: PrescriptionLineResponse[];
}

/**
 * Initial workspace payload (`GET /v1/encounters/{encounterId}/prescription`).
 * Matches backend `PrescriptionWorkspaceResponse`.
 */
export interface PrescriptionWorkspaceResponse {
  encounterId: string;
  canPrescribe: boolean;
  draft: PrescriptionResponse | null;
  effective: PrescriptionResponse | null;
}

export type SafetyCheckResultStatus = "PASSED" | "CONFLICT" | "UNVERIFIED";

export type SafetyWarningType =
  | "ALLERGY"
  | "INTERACTION"
  | "INTERACTION_UNVERIFIED"
  | string;

export interface PrescriptionSafetyWarningItem {
  warningType: SafetyWarningType;
  severity: string;
  title: string;
  message: string;
}

export interface AllergyConflictItem {
  activeIngredient: string;
  severity: string;
  clinicalManifestation: string | null;
  explanation: string;
}

export interface DdiConflictItem {
  ingredientA: string;
  ingredientB: string;
  severity: string;
  description: string;
  source: string | null;
}

/**
 * Safety evaluation snapshot (`POST` / `GET /v1/prescriptions/{prescriptionId}/safety-check`).
 * Matches backend `SafetyCheckResponse`.
 */
export interface SafetyCheckResponse {
  checkId: string;
  prescriptionId: string;
  evaluationDateTime: ISODateTimeString;
  systemDecision: SafetyDecision;
  canProceed: boolean;
  stale: boolean;
  clinicalJustification: string | null;
  allergyCheckResult: SafetyCheckResultStatus;
  allergySeverity: string | null;
  ddiCheckResult: SafetyCheckResultStatus;
  ddiSeverity: string | null;
  interactionSource: string | null;
  warnings: PrescriptionSafetyWarningItem[];
  allergyConflicts: AllergyConflictItem[];
  ddiConflicts: DdiConflictItem[];
}