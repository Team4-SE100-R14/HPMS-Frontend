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

