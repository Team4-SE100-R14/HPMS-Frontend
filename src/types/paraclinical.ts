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

// ==============================================================================
// Backend API Response / Request DTOs (ParaclinicalWorkController & OrderController)
// ==============================================================================

export type BackendParaclinicalServiceType = ParaclinicalServiceType;
export type BackendParaclinicalStatus = ParaclinicalDetailStatus;

export interface ParaclinicalServiceResponse {
  serviceCode: string;
  serviceName: string;
  serviceType: BackendParaclinicalServiceType;
  description?: string | null;
  requiresMediaAttachment: boolean;
}

export interface AdminParaclinicalServiceResponse
  extends ParaclinicalServiceResponse {
  isActive: boolean;
}

export interface CreateParaclinicalServiceRequest {
  serviceCode: string;
  serviceName: string;
  serviceType: BackendParaclinicalServiceType;
  description?: string | null;
  requiresMediaAttachment?: boolean;
}

export interface UpdateParaclinicalServiceRequest {
  serviceName?: string;
  serviceType?: BackendParaclinicalServiceType;
  description?: string | null;
  requiresMediaAttachment?: boolean;
  isActive?: boolean;
}

export interface WorklistItemResponse {
  detailId: string;
  orderId: string;
  serviceCode: string;
  serviceName: string;
  serviceType: BackendParaclinicalServiceType;
  status: BackendParaclinicalStatus;
  patientId: string;
  patientName: string;
  provisionalDiagnosis?: string | null;
  orderedByStaffId?: string | null;
  orderedByName?: string | null;
  orderedAt: ISODateTimeString;
  technicianId?: string | null;
  technicianName?: string | null;
  startedTime?: ISODateTimeString | null;
  requiresMediaAttachment?: boolean;
}

export interface MediaAttachmentResponse {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: ISODateTimeString;
  uploadedByStaffId?: string | null;
}

export interface ParaclinicalDetailResponse {
  detailId: string;
  serviceCode: string;
  serviceName: string;
  serviceType: BackendParaclinicalServiceType;
  status: BackendParaclinicalStatus;
  requiresMediaAttachment?: boolean;
  quantitativeResult?: string | null;
  qualitativeConclusion?: string | null;
  startedTime?: ISODateTimeString | null;
  completedTime?: ISODateTimeString | null;
  technicianId?: string | null;
  technicianName?: string | null;
  attachments: MediaAttachmentResponse[];
}

export interface ParaclinicalDetailUpdateResponse {
  orderId: string;
  orderStatus: ParaclinicalOrderStatus;
  detail: ParaclinicalDetailResponse;
}

export interface SaveResultRequest {
  quantitativeResult?: string | null;
  qualitativeConclusion?: string | null;
}

export interface InitiateUploadRequest {
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface UploadPartUrl {
  partNumber: number;
  url: string;
}

export interface InitiateUploadResponse {
  key: string;
  mode: "SINGLE" | "MULTIPART";
  url?: string | null;
  headers: Record<string, string>;
  uploadId?: string | null;
  partSizeBytes: number;
  parts: UploadPartUrl[];
  expiresInSeconds: number;
}

export interface UploadedPartRequest {
  partNumber: number;
  eTag: string;
}

export interface CompleteUploadRequest {
  key: string;
  originalFileName: string;
  uploadId?: string | null;
  parts?: UploadedPartRequest[] | null;
}

export interface AbortUploadRequest {
  key: string;
  uploadId: string;
}

export interface AttachmentDownloadResponse {
  url: string;
  fileName: string;
  mimeType: string;
  expiresInSeconds: number;
}

export interface OrderCompletedNotification {
  orderId: string;
  encounterId: string;
  completedAt: ISODateTimeString;
}

export interface CreateParaclinicalOrderRequest {
  provisionalDiagnosis: string;
  serviceCodes: string[];
}

export interface ParaclinicalOrderResponse {
  orderId: string;
  encounterId: string;
  provisionalDiagnosis: string;
  status: ParaclinicalOrderStatus | string;
  orderedAt: ISODateTimeString;
  orderedByStaffId: string | null;
  orderedByName: string | null;
  acknowledgedAt: ISODateTimeString | null;
  acknowledgedByStaffId: string | null;
  details: ParaclinicalDetailResponse[];
}

