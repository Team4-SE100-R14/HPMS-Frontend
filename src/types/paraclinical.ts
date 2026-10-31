/**
 * ==============================================================================
 * Paraclinical Workstation (Laboratory & Imaging) Types
 * Aligned with Backend: com.hpms.entity.paraclinical
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { MedicalStaff } from "./auth";
import type { ClinicalEncounter } from "./consultation";

/**
 * Paraclinical service category.
 */
export type ParaclinicalServiceType = "LABORATORY" | "IMAGING";

/**
 * Order overall workflow status.
 */
export type ParaclinicalOrderStatus = "PENDING" | "PROCESSING" | "COMPLETED";

/**
 * Individual test item status.
 */
export type ParaclinicalDetailStatus = "PENDING" | "PROCESSING" | "COMPLETED";

/**
 * Paraclinical service catalog master.
 * Matches backend `com.hpms.entity.paraclinical.ParaclinicalService`.
 */
export interface ParaclinicalService {
  serviceCode: string;
  serviceName: string;
  serviceType: ParaclinicalServiceType;
  description?: string | null;
  requiresMediaAttachment: boolean;
  isActive: boolean;
}

/**
 * Media attachment for imaging (X-Ray, CT, Ultrasound) and laboratory scans.
 * Matches backend `com.hpms.entity.paraclinical.MediaAttachment`.
 */
export interface MediaAttachment {
  attachmentId: string;
  detailId: string;
  originalFileName: string;
  storedFileName: string;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash?: string | null;
  uploadedByStaffId?: string | null;
  uploadedByStaff?: MedicalStaff | null;
  uploadedAt: ISODateTimeString;
}

/**
 * Individual test order line detail.
 * Matches backend `com.hpms.entity.paraclinical.ParaclinicalOrderDetail`.
 */
export interface ParaclinicalOrderDetail {
  detailId: string;
  orderId: string;
  serviceCode: string;
  service?: ParaclinicalService | null;
  serviceType: ParaclinicalServiceType;
  quantitativeResult?: string | null;
  qualitativeConclusion?: string | null;
  detailStatus: ParaclinicalDetailStatus;
  completedTime?: ISODateTimeString | null;
  technicianId?: string | null;
  technician?: MedicalStaff | null;
  attachments?: MediaAttachment[];
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

/**
 * Paraclinical lab/imaging order sheet header.
 * Matches backend `com.hpms.entity.paraclinical.ParaclinicalOrder`.
 */
export interface ParaclinicalOrder {
  orderId: string;
  encounterId: string;
  encounter?: ClinicalEncounter | null;
  orderDateTime: ISODateTimeString;
  provisionalDiagnosis?: string | null;
  overallStatus: ParaclinicalOrderStatus;
  orderedBy?: MedicalStaff | null;
  details?: ParaclinicalOrderDetail[];
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

// ==============================================================================
// Paraclinical Payloads & DTOs
// ==============================================================================

export interface CreateParaclinicalOrderPayload {
  encounterId: string;
  provisionalDiagnosis?: string;
  serviceCodes: string[];
}

export interface UpdateOrderDetailResultPayload {
  detailId: string;
  quantitativeResult?: string;
  qualitativeConclusion?: string;
  detailStatus: ParaclinicalDetailStatus;
}

