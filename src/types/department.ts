/**
 * Hospital department catalog and bed-inventory models
 * (`/v1/departments`, `/v1/admin/departments`, `/v1/admin/beds`).
 */

import type { ISODateTimeString } from "./common";

export type DepartmentType =
  | "EMERGENCY"
  | "OUTPATIENT"
  | "INPATIENT"
  | "PARACLINICAL"
  | "ADMINISTRATIVE"
  | "OTHER";

export interface DepartmentResponse {
  departmentCode: string;
  departmentName: string;
  /** Kept as `string` so a type added by the backend later still renders. */
  departmentType: DepartmentType | string;
  hasBeds: boolean;
  isActive: boolean;
  staffCount: number;
  bedCount: number;
}

export interface CreateDepartmentRequest {
  departmentCode: string;
  departmentName: string;
  departmentType: DepartmentType | string;
  hasBeds?: boolean;
  isActive?: boolean;
}

export interface UpdateDepartmentRequest {
  departmentName?: string;
  departmentType?: DepartmentType | string;
  hasBeds?: boolean;
  isActive?: boolean;
}

export interface DepartmentListQuery {
  activeOnly?: boolean;
  hasBeds?: boolean;
  type?: string;
  q?: string;
}

export interface AdminBedResponse {
  bedId: string;
  roomNumber: string;
  departmentCode: string;
  departmentName: string;
  bedStatus: string;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

export interface CreateBedRequest {
  bedId: string;
  roomNumber: string;
  departmentCode: string;
}

export interface BulkBedImportRowError {
  rowNumber: number;
  bedId: string;
  roomNumber: string;
  message: string;
}

export interface BulkBedImportResponse {
  departmentCode: string;
  departmentName: string;
  totalRows: number;
  createdCount: number;
  failedCount: number;
  createdBeds: AdminBedResponse[];
  errors: BulkBedImportRowError[];
}

/** A department as offered by dropdowns and checkbox lists. */
export interface DepartmentOption {
  code: string;
  name: string;
  type: DepartmentType | string;
  hasBeds: boolean;
  isActive: boolean;
}
