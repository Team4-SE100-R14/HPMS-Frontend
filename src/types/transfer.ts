/**
 * Outpatient hospital transfer form contracts (`CV-YY-xxxx`).
 * Aligned with Backend PR #47 (`com.hpms.dto.*.transfer`).
 */

import type { ISODateString, ISODateTimeString } from "./common";
import type { AcuityCategory } from "./consultation";

export type HospitalTransferStatus = "ISSUED" | "DEPARTED" | "CANCELLED";

export type TransferReason =
  | "PROFESSIONAL_LEVEL"
  | "BEYOND_CAPABILITY"
  | "PATIENT_REQUEST";

export type TransportMeans = "AMBULANCE" | "PRIVATE_VEHICLE";

export type EscortTitle =
  | "DOCTOR"
  | "ASSISTANT_DOCTOR"
  | "NURSE"
  | "MIDWIFE";

export type TransferValidity = "TEN_WORKING_DAYS" | "ONE_YEAR";

export interface TransferDestinationContact {
  fullName: string;
  phone: string;
}

export interface TransferEscort {
  fullName: string;
  title: EscortTitle;
  qualification: string;
}

export interface TransferPatientResponse {
  patientId: string;
  fullName: string;
  dateOfBirth: ISODateString | null;
  gender: string | null;
  address: string | null;
  healthInsuranceNumber: string | null;
}

export interface TransferClinicalDiagnosis {
  icd10Code: string;
  diseaseName: string;
}

export interface TransferServiceResult {
  serviceName: string;
  quantitativeResult: string | null;
  conclusion: string | null;
  completedAt: ISODateTimeString | null;
}

export interface TransferPendingService {
  serviceName: string;
  status: string;
}

export interface TransferMedicationLine {
  name: string;
  activeIngredient: string | null;
  strength: string | null;
  quantity: number | null;
  route: string | null;
  frequency: string | null;
  instructions: string | null;
  durationDays: number | null;
}

export interface TransferClinicalSummary {
  departmentName: string | null;
  treatmentFrom: ISODateTimeString | null;
  chiefComplaint: string | null;
  clinicalSymptoms: string | null;
  diagnosis: TransferClinicalDiagnosis | null;
  secondaryDiagnoses?: TransferClinicalDiagnosis[];
  results: TransferServiceResult[];
  pendingServices: TransferPendingService[];
  medications: TransferMedicationLine[];
}

export interface TransferDraftResponse {
  patient: TransferPatientResponse;
  clinicalSummary: TransferClinicalSummary;
}

export interface TransferSummaryResponse {
  transferId: string;
  encounterId: string;
  status: HospitalTransferStatus | string;
  destinationName: string;
  urgency: AcuityCategory | string;
  reason: TransferReason | string;
  signedAt: ISODateTimeString;
  validUntil: ISODateString | null;
  cancelReason: string | null;
  cancelledAt: ISODateTimeString | null;
  departedAt: ISODateTimeString | null;
}

export interface HospitalTransferResponse {
  transfer: TransferSummaryResponse;
  patient: TransferPatientResponse;
  clinicalSummary: TransferClinicalSummary;
  destinationAddress: string | null;
  destinationContact: TransferDestinationContact | null;
  consultationOpinion: string | null;
  requestedBy: string | null;
  insuranceNoticeConfirmed: boolean;
  conditionAtTransfer: string;
  treatmentPlan: string;
  proceduresPerformed: string | null;
  transport: TransportMeans | string;
  escort: TransferEscort | null;
  explainedTo: string;
  insuranceValidity: TransferValidity | string | null;
  signedByName: string | null;
  departureConfirmedByName: string | null;
  finalCondition: string | null;
  draftPrescriptionPending: boolean;
}

export interface SignTransferRequest {
  destinationName: string;
  destinationAddress?: string | null;
  destinationContact?: TransferDestinationContact | null;
  urgency: AcuityCategory;
  reason: TransferReason;
  consultationOpinion?: string | null;
  requestedBy?: string | null;
  insuranceNoticeConfirmed?: boolean;
  conditionAtTransfer: string;
  treatmentPlan: string;
  proceduresPerformed?: string | null;
  transport: TransportMeans;
  escort?: TransferEscort | null;
  explainedTo: string;
  insuranceValidity?: TransferValidity | null;
}

export interface CancelTransferRequest {
  reason: string;
}

export interface ConfirmDepartureRequest {
  formHandedOver: true;
  finalCondition?: string | null;
  equipmentConfirmed?: boolean;
}
